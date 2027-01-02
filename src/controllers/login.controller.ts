import { randomInt } from 'node:crypto';
import { Response } from 'express';
import { Login } from '../models/login.model';
import { User } from '../models/users.model';
import { encrypt, generateToken, getChangePwdLink, getRandomSecureString } from '../helpers';
import { Environments, RedisConstants, Tokens } from '../constant';
import { ApiResponse, HTTP_STATUS_CODES, Status } from '../api';
import { HandleException } from '../decorators/exception.decorator';
import { CustomReq } from '../interfaces';
import { modelUpdateObject } from '../config/db_models.config';
import connectRedis from '@config/redis.config';
import { getCookieOptions, getNonHttpOnlyCookieOptions } from '@config/cookie.config';

class LoginController {
  @HandleException()
  public static async login(request: CustomReq, response: Response): Promise<Response> {
    const reply = new ApiResponse();
    const REDIS_CLIENT = connectRedis();

    const { phone } = request.body;
    let { loginRecord, userRecord } = request;

    const appEnvironment = process.env.APP_ENV || 'local';
    const isSecureCookie = appEnvironment !== 'local';

    const access_token = generateToken(phone, Tokens.ACCESS);
    const refresh_token = generateToken(phone, Tokens.REFRESH);
    const sessions = { token: refresh_token, isLoggedIn: true, loginAt: new Date(), access_token };

    if (loginRecord) {
      loginRecord.sessions.push(sessions);
      loginRecord.updatedAt = new Date();

      await loginRecord.save();
    } else {
      await Login.create({
        phone,
        loggedInUser: userRecord,
        sessions: [sessions],
      });
    }

    reply.STATUS = Status.SUCCESS;
    reply.MESSAGE = 'Login successfull';
    reply.DATA = {
      access_token,
      refresh_token,
      phone,
      name: userRecord.name,
      _id: userRecord._id,
      email: userRecord.email,
    };
    reply.ENTRY_BY = phone;

    // Setting up cookies
    response.cookie('authorization', access_token, getCookieOptions(isSecureCookie, 1 * 60 * 1000));
    response.cookie(
      'login_status',
      'true',
      getNonHttpOnlyCookieOptions(isSecureCookie, 5 * 24 * 60 * 60 * 1000)
    );
    response.cookie(
      'token',
      refresh_token,
      getCookieOptions(isSecureCookie, 5 * 24 * 60 * 60 * 1000)
    );

    const userId = typeof userRecord._id === 'string' ? userRecord._id : userRecord._id.toString();
    const authorizer = getRandomSecureString(16);
    const link = `${getChangePwdLink(appEnvironment)}?xuid=${encrypt(userId)}&authorizer=${authorizer}`;
    const supportUrl = 'mailto:' + process.env.SUPPORT_EMAIL;
    const redisKey = `${RedisConstants.XUID_TOKEN_PREFIX}:${userId}`;
    const payload = {
      content: {
        email: userRecord.email,
        ipAddress: request.ip || '0.0.0.0',
        link,
        supportUrl,
        subject: `New login detected for account having phone number ${userRecord.phone} at ${new Date().toLocaleString()}.`,
        username: userRecord.name,
      },
      timestamp: new Date().toLocaleString('hi-In'),
    };

    await REDIS_CLIENT.setex(redisKey, 10 * 60, authorizer);
    await REDIS_CLIENT.publish(
      RedisConstants.LOGIN_NOTIFICATION_CHANNEL_NAME,
      JSON.stringify(payload)
    );

    return response.status(HTTP_STATUS_CODES.OK).json(reply);
  }

  @HandleException()
  public static async logout(request: CustomReq, response: Response): Promise<Response> {
    const { authenticatedUser } = request;
    const reply = new ApiResponse();

    const appEnvironment = process.env.APP_ENV || 'local';
    const isSecureCookie = appEnvironment !== 'local';

    let authorization = request.headers.authorization || request.cookies.authorization || '';
    let refreshToken = request.headers['x-ref-token'] || request.cookies.token || '';

    if (!authorization || !refreshToken) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Please provide valid tokens';
      reply.ENTRY_BY = authenticatedUser.phone || request.ip || '0.0.0.0';

      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    if (authorization.startsWith('Bearer')) {
      authorization = authorization.split('Bearer ')[1];
    }

    const { _id } = authenticatedUser;
    const REDIS_CLIENT = connectRedis();
    const user = await Login.findOneAndUpdate(
      { loggedInUser: _id, 'sessions.token': refreshToken },
      { $set: { 'sessions.$.logoutAt': new Date(), 'sessions.$.isLoggedIn': false } },
      modelUpdateObject()
    ).exec();

    if (user) {
      await REDIS_CLIENT.del(`portfolio-backend:auth:${authorization}`);

      reply.STATUS = Status.SUCCESS;
      reply.MESSAGE = 'Logout successful';
      reply.ENTRY_BY = authenticatedUser.phone;

      const cookieOpts = getCookieOptions(isSecureCookie, 0);
      const nonHttpCookieOpts = getNonHttpOnlyCookieOptions(isSecureCookie, 0);

      delete cookieOpts.maxAge;
      delete nonHttpCookieOpts.maxAge;

      response.clearCookie('authorization', cookieOpts);
      response.clearCookie('token', cookieOpts);
      response.clearCookie('login_status', nonHttpCookieOpts);

      return response.status(HTTP_STATUS_CODES.OK).json(reply);
    } else {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Invalid user';
      reply.ENTRY_BY = authenticatedUser.phone;

      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }
  }

  @HandleException()
  public static async getMe(request: CustomReq, response: Response): Promise<Response> {
    const { authenticatedUser } = request;
    const reply = new ApiResponse();

    reply.STATUS = Status.SUCCESS;
    reply.MESSAGE = 'Api operation was successful';
    reply.DATA = {
      message: 'User details fetched successfully',
      user: { name: authenticatedUser.name, email: authenticatedUser.email },
    };
    reply.ENTRY_BY = authenticatedUser.phone || request.ip || '0.0.0.0';
    return response.status(HTTP_STATUS_CODES.OK).json(reply);
  }

  @HandleException()
  public static async requestOtp(request: CustomReq, response: Response): Promise<Response> {
    const reply = new ApiResponse();
    const REDIS_CLIENT = connectRedis();
    const identifier = (
      request.body.identifier ||
      request.body.email ||
      request.body.phone ||
      ''
    ).trim();
    const { captchaId } = request.body;

    if (!identifier) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Please provide a valid registered email address or phone number.';
      reply.ENTRY_BY = request.ip || '0.0.0.0';
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    const normalizedIdentifier = identifier.toLowerCase();
    const user = await User.findOne({
      $or: [{ email: normalizedIdentifier }, { phone: identifier }],
    }).exec();

    if (!user) {
      reply.STATUS = Status.NOT_FOUND;
      reply.MESSAGE = 'No account found with this email address or phone number.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.NOT_FOUND).json(reply);
    }

    const appEnvironment = process.env.APP_ENV || Environments.LOCAL;
    const isLocal = appEnvironment === Environments.LOCAL;

    // Generate 6-digit OTP (default to '123456' in local environment)
    const otp = isLocal ? '123456' : randomInt(100000, 1000000).toString();

    const otpPayload = {
      otp,
      identifier: normalizedIdentifier,
      email: user.email,
      phone: user.phone,
      userId: user.id,
      verified: false,
      createdAt: new Date().toISOString(),
    };

    // Store in Redis with 10-minute expiry (600s) for all user identifiers
    const redisKeys = [
      `${RedisConstants.OTP_PREFIX}:${normalizedIdentifier}`,
      `${RedisConstants.OTP_PREFIX}:${user.id}`,
    ];
    if (user.email) redisKeys.push(`${RedisConstants.OTP_PREFIX}:${user.email.toLowerCase()}`);
    if (user.phone) redisKeys.push(`${RedisConstants.OTP_PREFIX}:${user.phone}`);

    for (const key of new Set(redisKeys)) {
      await REDIS_CLIENT.setex(key, 10 * 60, JSON.stringify(otpPayload));
    }

    // Delete validated captcha key from Redis to prevent replay
    if (captchaId) {
      await REDIS_CLIENT.del(`portfolio_backend:captcha:${captchaId}`);
    }

    // If local, do not send email. In non-local environments, publish to Redis channel for worker
    if (!isLocal && user.email) {
      const workerPayload = {
        content: {
          email: user.email,
          username: user.name,
          otp,
          subject: 'Password Reset Verification Code',
          supportUrl: 'mailto:' + (process.env.SUPPORT_EMAIL || 'support@codingworks.in'),
        },
        timestamp: new Date().toLocaleString('hi-In'),
      };

      await REDIS_CLIENT.publish(
        RedisConstants.FORGOT_PASSWORD_CHANNEL_NAME,
        JSON.stringify(workerPayload)
      );
    }

    reply.STATUS = Status.SUCCESS;
    reply.MESSAGE = isLocal
      ? 'Local environment: Default OTP is 123456.'
      : 'OTP has been sent to your registered contact.';
    reply.ENTRY_BY = identifier;

    return response.status(HTTP_STATUS_CODES.OK).json(reply);
  }

  @HandleException()
  public static async verifyOtp(request: CustomReq, response: Response): Promise<Response> {
    const reply = new ApiResponse();
    const REDIS_CLIENT = connectRedis();
    const identifier = (
      request.body.identifier ||
      request.body.email ||
      request.body.phone ||
      ''
    ).trim();
    const { otp } = request.body;

    if (!identifier || !otp) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Identifier (email or phone) and OTP are required.';
      reply.ENTRY_BY = request.ip || '0.0.0.0';
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    const normalizedIdentifier = identifier.toLowerCase();
    let storedDataStr = await REDIS_CLIENT.get(
      `${RedisConstants.OTP_PREFIX}:${normalizedIdentifier}`
    );

    // If not found directly under identifier key, try resolving by user
    if (!storedDataStr) {
      const user = await User.findOne({
        $or: [{ email: normalizedIdentifier }, { phone: identifier }],
      }).exec();

      if (user) {
        storedDataStr =
          (await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.id}`)) ||
          (user.email
            ? await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.email.toLowerCase()}`)
            : null) ||
          (user.phone
            ? await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.phone}`)
            : null);
      }
    }

    if (!storedDataStr) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'OTP has expired or request is invalid. Please request a new OTP.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    const storedData = JSON.parse(storedDataStr);
    if (storedData.otp !== otp.toString().trim()) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Invalid OTP. Please enter the correct 6-digit code.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    // Mark OTP as verified and keep for 10 minutes so user can complete password reset
    storedData.verified = true;
    const redisKeys = [
      `${RedisConstants.OTP_PREFIX}:${normalizedIdentifier}`,
      `${RedisConstants.OTP_PREFIX}:${storedData.userId}`,
    ];
    if (storedData.email)
      redisKeys.push(`${RedisConstants.OTP_PREFIX}:${storedData.email.toLowerCase()}`);
    if (storedData.phone) redisKeys.push(`${RedisConstants.OTP_PREFIX}:${storedData.phone}`);

    for (const key of new Set(redisKeys)) {
      await REDIS_CLIENT.setex(key, 10 * 60, JSON.stringify(storedData));
    }

    reply.STATUS = Status.SUCCESS;
    reply.MESSAGE = 'OTP verified successfully. You may now reset your password.';
    reply.ENTRY_BY = identifier;

    return response.status(HTTP_STATUS_CODES.OK).json(reply);
  }

  @HandleException()
  public static async resetPassword(request: CustomReq, response: Response): Promise<Response> {
    const reply = new ApiResponse();
    const REDIS_CLIENT = connectRedis();
    const identifier = (
      request.body.identifier ||
      request.body.email ||
      request.body.phone ||
      ''
    ).trim();
    const { newPassword, confirmPassword, captchaId } = request.body;

    if (!identifier || !newPassword || !confirmPassword) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'All fields are required.';
      reply.ENTRY_BY = request.ip || '0.0.0.0';
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    if (newPassword !== confirmPassword) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'New password and confirm password do not match.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    if (newPassword.length < 8) {
      reply.STATUS = Status.VALIDATION;
      reply.MESSAGE = 'Password must be at least 8 characters long.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.BAD_REQUEST).json(reply);
    }

    const normalizedIdentifier = identifier.toLowerCase();
    let storedDataStr = await REDIS_CLIENT.get(
      `${RedisConstants.OTP_PREFIX}:${normalizedIdentifier}`
    );
    let user = await User.findOne({
      $or: [{ email: normalizedIdentifier }, { phone: identifier }],
    })
      .select('+password')
      .exec();

    if (!storedDataStr && user) {
      storedDataStr =
        (await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.id}`)) ||
        (user.email
          ? await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.email.toLowerCase()}`)
          : null) ||
        (user.phone ? await REDIS_CLIENT.get(`${RedisConstants.OTP_PREFIX}:${user.phone}`) : null);
    }

    if (!storedDataStr) {
      reply.STATUS = Status.UNAUTHORISED;
      reply.MESSAGE =
        'Session expired or OTP not verified. Please restart the password reset process.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.UNAUTHORISED).json(reply);
    }

    const storedData = JSON.parse(storedDataStr);
    if (!storedData.verified) {
      reply.STATUS = Status.UNAUTHORISED;
      reply.MESSAGE = 'OTP was not verified. Please verify OTP first.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.UNAUTHORISED).json(reply);
    }

    if (!user) {
      reply.STATUS = Status.NOT_FOUND;
      reply.MESSAGE = 'User not found.';
      reply.ENTRY_BY = identifier;
      return response.status(HTTP_STATUS_CODES.NOT_FOUND).json(reply);
    }

    user.password = newPassword;
    user.updatedAt = new Date();
    await user.save(); // triggers userSchema.pre('save') which hashes password

    // Invalidate any existing active login sessions
    const userLoginRecord = await Login.findOne({ loggedInUser: user._id }).exec();

    if (userLoginRecord && userLoginRecord.sessions?.length > 0) {
      for (const session of userLoginRecord.sessions) {
        if (session.isLoggedIn) {
          session.logoutAt = new Date();
          session.isLoggedIn = false;
          if (session.access_token) {
            await REDIS_CLIENT.del(`${RedisConstants.LOGGED_IN_USER_FLAG}:${session.access_token}`);
          }
          if (session.token) {
            await REDIS_CLIENT.set(`${RedisConstants.PWD_CHANGED_FLAG}:${session.token}`, 'true');
          }
        }
      }
      userLoginRecord.updatedAt = new Date();
      await userLoginRecord.save();
    }

    // Clear OTP keys from Redis
    const redisKeys = [
      `${RedisConstants.OTP_PREFIX}:${normalizedIdentifier}`,
      `${RedisConstants.OTP_PREFIX}:${user.id}`,
    ];
    if (user.email) redisKeys.push(`${RedisConstants.OTP_PREFIX}:${user.email.toLowerCase()}`);
    if (user.phone) redisKeys.push(`${RedisConstants.OTP_PREFIX}:${user.phone}`);

    for (const key of new Set(redisKeys)) {
      await REDIS_CLIENT.del(key);
    }

    if (captchaId) {
      await REDIS_CLIENT.del(`portfolio_backend:captcha:${captchaId}`);
    }

    reply.STATUS = Status.SUCCESS;
    reply.MESSAGE =
      'Password has been updated successfully. You can now login with your new password.';
    reply.ENTRY_BY = identifier;

    return response.status(HTTP_STATUS_CODES.OK).json(reply);
  }
}

export default LoginController;
