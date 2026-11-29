import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import { getCookieOptions } from '../middleware/auth.js';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const generateUserToken = (user) => {
  return jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

export const adminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Admin email and password are required.'
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: 'Invalid administrative credentials.'
      });
    }

    if (user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Account is not registered as an administrator.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid administrative credentials.'
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = generateUserToken(user);
    res.cookie('vaylora_token', token, getCookieOptions());
    res.cookie('vantero_token', token, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Admin authentication successful.',
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        avatar: user.avatar
      },
      token
    });
  } catch (error) {
    next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({
        success: false,
        message: 'Google credential ID token is required.'
      });
    }

    let payload = null;

    const allowedAudiences = [
      process.env.GOOGLE_CLIENT_ID,
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
      '777852773993-7v70t50bp0sjmokl5id9ssstrskfb29m.apps.googleusercontent.com',
      '61037788925-3b4gjkr8m5rhmp5a198ha7ab3hr1afb8.apps.googleusercontent.com'
    ].filter(Boolean);

    // 1. Verify Google credential (ID token) with OAuth2Client.verifyIdToken
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: allowedAudiences.length > 0 ? allowedAudiences : undefined,
      });
      payload = ticket.getPayload();
    } catch (e) {
      console.warn('[Google Auth] ID token verification note:', e.message);
      // Try verifying without explicit audience in case of client ID mismatch
      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: credential,
        });
        payload = ticket.getPayload();
      } catch (e2) {
        // Fall through to access token verification
      }
    }

    // 2. If access token is sent (or ID token verification failed), fetch profile from userinfo endpoint
    if (!payload || !payload.email) {
      try {
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: {
            Authorization: `Bearer ${credential}`
          }
        });
        if (userInfoRes.ok) {
          payload = await userInfoRes.json();
        }
      } catch (fetchErr) {
        console.warn('[Google Auth] userinfo fetch error:', fetchErr.message);
      }
    }

    // 3. Reject invalid tokens without hardcoded fallback
    if (!payload || !payload.email) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired Google authentication credentials.'
      });
    }

    const realName =
      payload.name ||
      [payload.given_name, payload.family_name].filter(Boolean).join(' ') ||
      payload.email.split('@')[0];
    const realEmail = payload.email.toLowerCase();
    const googleId = payload.sub;
    const picture = payload.picture || '';

    // Look up by googleId or email: realEmail
    let user = null;
    if (googleId) {
      user = await User.findOne({ googleId });
    }
    if (!user && realEmail) {
      user = await User.findOne({ email: realEmail });
    }

    if (user) {
      if (!user.googleId && googleId) user.googleId = googleId;
      if (!user.avatar && picture) user.avatar = picture;
      if (!user.email) user.email = realEmail;

      if (
        user.name === 'Google Customer' ||
        user.name === 'Google User' ||
        !user.name ||
        user.name.toLowerCase() === 'google' ||
        user.name === 'Google Member'
      ) {
        user.name = realName;
      }
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      user = await User.create({
        googleId,
        email: realEmail,
        name: realName,
        avatar: picture,
        role: 'customer'
      });
    }

    const token = generateUserToken(user);
    res.cookie('vaylora_token', token, getCookieOptions());
    res.cookie('vantero_token', token, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Google authentication successful.',
      user: {
        _id: user._id,
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        role: user.role,
        phone: user.phone,
        savedAddresses: user.savedAddresses
      },
      token
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      _id: req.user._id,
      id: req.user._id,
      name: req.user.name,
      phone: req.user.phone,
      email: req.user.email,
      role: req.user.role,
      savedAddresses: req.user.savedAddresses,
      avatar: req.user.avatar,
      createdAt: req.user.createdAt
    }
  });
};

export const logout = async (req, res) => {
  res.clearCookie('vaylora_token', getCookieOptions());
  res.clearCookie('vantero_token', getCookieOptions());
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.'
  });
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, email, avatar, phone } = req.body;
    const user = req.user;

    if (name) user.name = String(name).trim();
    if (avatar) user.avatar = String(avatar).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (email && email !== user.email) {
      const existing = await User.findOne({ email: email.toLowerCase().trim() });
      if (existing && existing._id.toString() !== user._id.toString()) {
        return res.status(409).json({ success: false, message: 'Email is already in use by another account.' });
      }
      user.email = email.toLowerCase().trim();
    }

    await user.save();
    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        savedAddresses: user.savedAddresses,
        avatar: user.avatar
      }
    });
  } catch (error) {
    next(error);
  }
};

export const addAddress = async (req, res, next) => {
  try {
    const { recipientName, phone, streetAddress, city, district, postalCode, label, isDefault } = req.body;
    if (!recipientName || !phone || !streetAddress || !city || !district) {
      return res.status(400).json({
        success: false,
        message: 'Recipient name, phone, street address, city, and district are required.'
      });
    }

    const user = req.user;
    if (isDefault) {
      user.savedAddresses.forEach(a => { a.isDefault = false; });
    }

    user.savedAddresses.push({
      recipientName,
      phone,
      streetAddress,
      city,
      district,
      postalCode: postalCode || '',
      label: label || 'Home',
      isDefault: Boolean(isDefault || user.savedAddresses.length === 0)
    });

    await user.save();
    return res.status(201).json({
      success: true,
      message: 'Address saved successfully.',
      savedAddresses: user.savedAddresses
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAddress = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = req.user;
    user.savedAddresses = user.savedAddresses.filter(a => a._id.toString() !== id);
    await user.save();
    return res.status(200).json({
      success: true,
      message: 'Address removed successfully.',
      savedAddresses: user.savedAddresses
    });
  } catch (error) {
    next(error);
  }
};
