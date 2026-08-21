const express = require("express");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
require("dotenv").config();

const User = require("../models/User");
const router = express.Router();

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ================= GOOGLE SIGN-IN =================
// Frontend se Google ID Token aata hai, hum verify karke JWT return karte hain
router.post("/google", async (req, res) => {
  try {
    const { credential } = req.body;

    if (!credential) {
      return res.status(400).json({
        success: false,
        message: "Google credential token is required",
      });
    }

    if (!process.env.GOOGLE_CLIENT_ID) {
      return res.status(500).json({
        success: false,
        message: "GOOGLE_CLIENT_ID is missing in .env",
      });
    }

    // Google token verify karo
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    const { sub: googleId, email, name, picture } = payload;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Could not get email from Google account",
      });
    }

    // Check karo user already exists ya nahi
    let user = await User.findOne({ email: email.toLowerCase() });

    if (!user) {
      // Naya user banao (Google se aaya hai, password nahi hoga)
      user = await User.create({
        name: name || email.split("@")[0],
        email: email.toLowerCase(),
        password: `google_oauth_${googleId}`, // placeholder password
        profilePic: picture || "",
      });
    } else {
      // Existing user ka profile pic update karo agar Google se naya mila
      if (picture && !user.profilePic) {
        user.profilePic = picture;
        await user.save();
      }
    }

    // JWT token generate karo
    const token = jwt.sign(
      {
        id: user._id,
        email: user.email,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Google sign-in successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        profilePic: user.profilePic,
      },
    });
  } catch (error) {
    console.error("Google Auth Error:", error.message);

    if (error.message?.includes("Token used too late")) {
      return res.status(401).json({
        success: false,
        message: "Google token expired. Please try signing in again.",
      });
    }

    return res.status(401).json({
      success: false,
      message: "Google sign-in failed. Invalid or expired token.",
    });
  }
});

module.exports = router;
