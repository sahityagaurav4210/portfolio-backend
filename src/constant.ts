const RE = require('re2');

export enum ModelNames {
  EVENTS = 'events',
  USERS = 'users',
  LOGIN = 'logins',
  PORTFOLIO = 'portfolios',
  CONTRACT = 'contracts',
  HIRING = 'hirings',
  WEBSITE_UPDATES = 'website_updates',
  LOGS = 'logs',
  CRYPTO = 'cryptos',
  PAGE_STATUS = 'page_status',
  FILES = 'user_files',
  SKILLS = 'skills',
  HOME = 'home',
  USER_CONFIG = 'user_configurations',
  PROJECTS = 'projects',
}

export enum EventNames {
  SHUT_DOWN = 'shutdown',
  CLIENT_ACCESS_TOKEN_GEN = 'client access token generated',
  ACCESS_TOKEN_REFRESHED = 'admin access token re-generated',
  CLIENT_ACCESS_TOKEN_REGEN = 'client access token re-generated',
  SINGLE_PORTFOLIO_FETCHED = 'portfolio of :portfolio_user was viewed',
  ALL_PORTFOLIO_FETCHED = 'portfolio list was viewed',
  PORTFOLIO_EDITED = 'portfolio of :portfolioId was edited',
  PORTFOLIO_CREATED = 'a new portfolio was created',
  PORTFOLIO_WEBSITE_VIEWED = 'portfolio website was viewed',
  PORTFOLIO_WEBSITE_EVENT_SYNC = 'portfolio website event synced',
  PORTFOLIO_WEBSITE_EVENT_SYNC_FAILED = 'portfolio website event sync failed',
  PORTFOLIO_WEBSITE_VIEW_FETCHED = 'portfolio website view fetched',
  PORTFOLIO_WEBSITE_TOTAL_VIEWS_FETCHED = 'portfolio website total views fetched',
  PORTFOLIO_FETCHED_BY_CLIENT = 'client viewed his portfolio',
  PORTFOLIO_WEBSITE_MONTHLY_VIEWS_FETCHED = 'portfolio website monthly views fetched',
  PORTFOLIO_WEBSITE_RESUME_DOWNLOADED = 'portfolio resume downloaded',
  SKILL_LIST_FETCHED = 'skill list was fetched by client',
  SKILL_CREATED = 'a new skill was added',
  SKILL_UPDATED = 'a skill was updated',
  SKILL_LIST_FETCHED_ADMIN = 'skill list was fetched by skill creator.',
  SKILL_DELETED_ADMIN = 'a skill was deleted (softly) by skill creator.',
  PROJECT_LIST_FETCHED = 'project list was fetched by client',
  PROJECT_CREATED = 'a new project was added',
  PROJECT_UPDATED = 'a project was updated',
  PROJECT_LIST_FETCHED_ADMIN = 'project list was fetched by project creator.',
  PROJECT_DELETED_ADMIN = 'a project was deleted (softly) by project creator.',
  CONTACT_FORM_FILLED = 'contact form was filled by a visitor',
  CONTACT_FORM_DELETED = 'a contact form was deleted (softly) by admin',
}

export enum Environments {
  PRODUCTION = 'production',
  DEVELOPMENT = 'development',
  LOCAL = 'local',
}

export enum HiringType {
  PART_TIME = 'part time',
  FULL_TIME = 'full time',
}

export enum FileTypes {
  RESUME = 'cv',
  AVATAR = 'avatar',
}

export enum CRON_EXPRESSIONS {
  EVERY_5_MIN = '*/5 * * * *',
  EVERY_6_MIN = '*/6 * * * *',
  EVERY_59_MIN = '*/59 * * * *',
}

export enum ProjectType {
  PERSONAL = 'personal',
  PROFESSIONAL = 'professional',
}

export enum ProjectDomain {
  TELECOMMUNICATION = 'telecommunication',
  GOVT = 'government',
  CORPORATE = 'corporate',
  FINTECH = 'fintech',
  EDTECH = 'edtech',
  OTHERS = 'others',
}

export const TokenExpiry = {
  ACCESS: process.env.ACCESS_TOKEN_EXP,
  REFRESH: process.env.REF_TOKEN_EXP,
  XAPI: process.env.X_API_EXP,
};

export const TokenSecrets = {
  ACCESS: process.env.ACCESS_TOKEN_SEC,
  REFRESH: process.env.REFRESH_TOKEN_SEC,
  XAPI: process.env.X_API_SEC,
};

export enum Tokens {
  ACCESS = 'ACCESS',
  REFRESH = 'REFRESH',
  XAPI = 'XAPI',
}

export const CLIENT_URL = 'https://gaurav-sahitya.netlify.app';

export const GlobalRegex = {
  USER_AGENT: /^(Portfolio.*WebApp\/v[0-9.]+)$/gm,
  IP: /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  CLASS_A_IP: /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3})$/,
  CLASS_B_IP: /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/,
  CLASS_C_IP: /^192\.168\.\d{1,3}\.\d{1,3}$/,
  CLIENT_NAME: /^[A-Za-z\s.,]{2,64}$/,
  MULTIPLE_URLS: /((?:https?:\/\/|www\.)[^\s,]+(?:(?:\s*,\s*)(?:https?:\/\/|www\.)[^\s,]+)*)/gi,
};

export enum RedisConstants {
  LOGIN_NOTIFICATION_CHANNEL_NAME = 'login_updates',
  PROFILE_UPDATE_CHANNEL_NAME = 'profile_updates',
  XUID_TOKEN_PREFIX = 'portfolio-backend:xuid-authorizer',
  XUID_PROFILE_AUTHORIZER_PREFIX = 'portfolio-backend:xuid-profile-authorizer',
  PWD_CHANGED_FLAG = 'portfolio-backend:auth:pwd-changed-flag',
  LOGGED_IN_USER_FLAG = 'portfolio-backend:auth',
  SKILL_ADDITION_CHANNEL_NAME = 'skill_additions',
  SKILL_UPDATE_CHANNEL_NAME = 'skill_updates',
  SKILL_DELETION_CHANNEL_NAME = 'skill_deletions',
  PROJECT_ADDITION_CHANNEL_NAME = 'project_additions',
  PROJECT_UPDATE_CHANNEL_NAME = 'project_updates',
  PROJECT_DELETION_CHANNEL_NAME = 'project_deletions',
  FORGOT_PASSWORD_CHANNEL_NAME = 'forgot_password_updates',
  OTP_PREFIX = 'portfolio-backend:otp',
}
