const bcrypt = require('bcryptjs');
const prisma = require('../../db/prisma');
const { AppError } = require('../../middleware/errorHandler');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../../utils/jwt');

const SALT_ROUNDS = 12;

async function register({ phone, email, password, fullName, role }) {
  const existing = await prisma.user.findUnique({ where: { phone } });
  if (existing) {
    throw new AppError('An account with this phone number already exists', 409, 'CONFLICT');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: { phone, email, passwordHash, fullName, role },
  });

  // Driver accounts get a linked Driver profile shell, filled in during onboarding.
  if (role === 'DRIVER') {
    await prisma.driver.create({
      data: { userId: user.id, licenseNumber: 'PENDING' },
    });
  }

  return issueTokens(user);
}

async function login({ phone, password }) {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    throw new AppError('Invalid phone number or password', 401, 'UNAUTHORIZED');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid phone number or password', 401, 'UNAUTHORIZED');
  }

  return issueTokens(user);
}

async function refresh({ refreshToken }) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHORIZED');
  }

  const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
  if (!stored || stored.revoked || stored.expiresAt < new Date()) {
    throw new AppError('Refresh token is no longer valid', 401, 'UNAUTHORIZED');
  }

  // Rotate: revoke the old token, issue a new pair.
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revoked: true } });

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) {
    throw new AppError('User no longer exists', 401, 'UNAUTHORIZED');
  }

  return issueTokens(user);
}

async function logout({ refreshToken }) {
  await prisma.refreshToken.updateMany({
    where: { token: refreshToken },
    data: { revoked: true },
  });
}

async function issueTokens(user) {
  const basePayload = { sub: user.id, role: user.role };

  const accessToken = signAccessToken(basePayload);
  const refreshTokenValue = signRefreshToken({ sub: user.id });

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await prisma.refreshToken.create({
    data: {
      token: refreshTokenValue,
      userId: user.id,
      expiresAt,
    },
  });

  return {
    accessToken,
    refreshToken: refreshTokenValue,
    user: {
      id: user.id,
      phone: user.phone,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
  };
}

module.exports = { register, login, refresh, logout };
