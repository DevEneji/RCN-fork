'use strict';

const profilesService = require('./profiles.service');
const { success } = require('../../utils/response');
const { BadRequestError } = require('../../errors/AppError');
const fs = require('fs/promises');
const { hasSupportedImageSignature } = require('../../utils/image');

async function getMyProfile(req, res, next) {
  try {
    const profile = await profilesService.getMyProfile(req.user.id);
    return success(res, { data: profile });
  } catch (err) {
    next(err);
  }
}

async function updateMyProfile(req, res, next) {
  try {
    const profile = await profilesService.updateProfile(
      req.user.id,
      req.user.role,
      req.user.profile?.id,
      req.body,
    );
    return success(res, { data: profile, message: 'Profile updated' });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const profile = await profilesService.getProfileById(req.params.id);
    return success(res, { data: profile });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const profile = await profilesService.updateProfile(
      req.user.id,
      req.user.role,
      req.params.id,
      req.body,
    );
    return success(res, { data: profile, message: 'Profile updated' });
  } catch (err) {
    next(err);
  }
}

async function uploadAvatar(req, res, next) {
  try {
    if (!req.file) {
      throw new BadRequestError('No image file uploaded');
    }
    const fileBuffer = await fs.readFile(req.file.path);
    if (!hasSupportedImageSignature(fileBuffer)) {
      await fs.unlink(req.file.path).catch(() => {});
      throw new BadRequestError('Uploaded file content is not a supported image');
    }
    const avatarUrl = `/uploads/${req.file.filename}`;
    const profile = await profilesService.updateAvatar(req.user.id, avatarUrl);
    return success(res, { data: { avatarUrl, profile }, message: 'Avatar uploaded successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { getMyProfile, updateMyProfile, getProfile, updateProfile, uploadAvatar };
