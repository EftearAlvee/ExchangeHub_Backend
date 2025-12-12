const express = require('express');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { upload, uploadVerification } = require('../middleware/upload');
const router = express.Router();

// Get current user's profile with full data
router.get('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get user profile by ID (public view)
router.get('/profile/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('name profilePicture bio location website interests socialLinks profileVisibility verified rating exchangesCompleted createdAt');
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Check profile visibility
    if (user.profileVisibility === 'private') {
      return res.status(403).json({ error: 'Profile is private' });
    }
    
    // If friends-only visibility, check authentication
    if (user.profileVisibility === 'friends' && (!req.user || req.user._id.toString() !== user._id.toString())) {
      return res.status(403).json({ error: 'Profile is only visible to friends' });
    }
    
    res.json(user);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update user profile with validation
router.put('/profile', auth, async (req, res) => {
  try {
    // Fields that can be updated by user
    const allowedUpdates = [
      'name', 'bio', 'website', 'phone', 'interests', 
      'socialLinks', 'profileVisibility'
    ];
    
    // Filter request body
    const updates = {};
    allowedUpdates.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });
    
    // Handle interests conversion from string to array
    if (req.body.interests && typeof req.body.interests === 'string') {
      updates.interests = req.body.interests.split(',')
        .map(i => i.trim())
        .filter(i => i.length > 0);
    }
    
    // Handle socialLinks if it's an object
    if (req.body.socialLinks && typeof req.body.socialLinks === 'object') {
      updates.socialLinks = {
        facebook: req.body.socialLinks.facebook || '',
        twitter: req.body.socialLinks.twitter || '',
        instagram: req.body.socialLinks.instagram || '',
        linkedin: req.body.socialLinks.linkedin || ''
      };
    }
    
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    
    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: user
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Upload profile picture
router.post('/profile/picture', auth, upload.single('profilePicture'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        success: false,
        error: 'No file uploaded' 
      });
    }
    
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { 
        profilePicture: `/uploads/${req.file.filename}`
      },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Profile picture updated successfully',
      profilePicture: user.profilePicture,
      user: user
    });
  } catch (error) {
    console.error('Error uploading profile picture:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// FACE VERIFICATION ENDPOINT
router.post('/verify-face', auth, uploadVerification.single('faceImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        success: false,
        error: 'No face image uploaded. Please take a clear selfie.' 
      });
    }
    
    // Check if user already verified
    const existingUser = await User.findById(req.user._id);
    if (existingUser.verified && existingUser.verificationStatus === 'approved') {
      return res.status(400).json({
        success: false,
        error: 'Your account is already verified.'
      });
    }
    
    // Update verification status to pending
    await User.findByIdAndUpdate(req.user._id, {
      verificationStatus: 'pending',
      'verificationData.faceImage': `/uploads/verification/${req.file.filename}`,
      'verificationData.method': 'face'
    });
    
    // SIMULATE FACE VERIFICATION PROCESS
    // In production, you would:
    // 1. Send to face recognition API (AWS Rekognition, Azure Face API, etc.)
    // 2. Compare with profile picture
    // 3. Return actual verification result
    
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // For demo: 80% success rate
    const isVerified = Math.random() > 0.2;
    
    if (isVerified) {
      const user = await User.findByIdAndUpdate(
        req.user._id,
        {
          verified: true,
          verificationStatus: 'approved',
          'verificationData.verifiedAt': new Date(),
          'verificationData.method': 'face',
          'verificationData.adminNotes': 'Automatically verified via face recognition'
        },
        { new: true }
      );
      
      res.json({
        success: true,
        message: '🎉 Face verification successful! Your account is now verified.',
        user: user,
        verification: {
          status: 'approved',
          method: 'face',
          verifiedAt: user.verificationData.verifiedAt
        }
      });
    } else {
      await User.findByIdAndUpdate(
        req.user._id,
        {
          verificationStatus: 'rejected',
          'verificationData.adminNotes': 'Face verification failed. Please ensure good lighting and clear face visibility.'
        }
      );
      
      res.status(400).json({
        success: false,
        error: 'Face verification failed. Please try again with better lighting and ensure your face is clearly visible.'
      });
    }
  } catch (error) {
    console.error('Error in face verification:', error);
    res.status(500).json({ 
      success: false,
      error: 'Verification service is temporarily unavailable. Please try again later.' 
    });
  }
});

// Get verification status
router.get('/verification-status', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('verified verificationStatus verificationData');
    
    res.json({
      success: true,
      verified: user.verified,
      status: user.verificationStatus,
      data: user.verificationData,
      isVerified: user.verified && user.verificationStatus === 'approved'
    });
  } catch (error) {
    console.error('Error fetching verification status:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Get profile completeness
router.get('/profile-completeness', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    res.json({
      success: true,
      completeness: user.profileCompleteness,
      missingFields: getMissingFields(user)
    });
  } catch (error) {
    console.error('Error fetching profile completeness:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Helper function to get missing profile fields
function getMissingFields(user) {
  const missing = [];
  
  if (!user.profilePicture || user.profilePicture === '') {
    missing.push('profile picture');
  }
  
  if (!user.bio || user.bio.trim() === '') {
    missing.push('bio');
  }
  
  if (!user.phone || user.phone.trim() === '') {
    missing.push('phone number');
  }
  
  if (!user.interests || user.interests.length === 0) {
    missing.push('interests');
  }
  
  if (!user.verified) {
    missing.push('verification');
  }
  
  return missing;
}

// Search users
router.get('/search', async (req, res) => {
  try {
    const { q, limit = 10, verifiedOnly = false } = req.query;
    
    if (!q) {
      return res.status(400).json({ 
        success: false,
        error: 'Search query is required' 
      });
    }
    
    const query = { $text: { $search: q } };
    
    // Filter by verification status if requested
    if (verifiedOnly === 'true') {
      query.verified = true;
      query.verificationStatus = 'approved';
    }
    
    const users = await User.find(
      query,
      { score: { $meta: "textScore" } }
    )
    .select('name profilePicture bio verified rating')
    .sort({ 
      verified: -1, // Show verified users first
      score: { $meta: "textScore" } 
    })
    .limit(parseInt(limit));
    
    res.json({
      success: true,
      count: users.length,
      users: users
    });
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Update user location
router.put('/location', auth, async (req, res) => {
  try {
    const { longitude, latitude } = req.body;
    
    if (!longitude || !latitude) {
      return res.status(400).json({ 
        success: false,
        error: 'Longitude and latitude are required' 
      });
    }
    
    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        location: {
          type: 'Point',
          coordinates: [parseFloat(longitude), parseFloat(latitude)]
        }
      },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Location updated successfully',
      location: user.location
    });
  } catch (error) {
    console.error('Error updating location:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Get nearby users with verification filter
router.get('/nearby', auth, async (req, res) => {
  try {
    const { 
      longitude, 
      latitude, 
      maxDistance = 10000, // meters
      verifiedOnly = false 
    } = req.query;
    
    const currentUser = await User.findById(req.user._id);
    
    const coordinates = [
      parseFloat(longitude) || currentUser.location.coordinates[0],
      parseFloat(latitude) || currentUser.location.coordinates[1]
    ];
    
    const query = {
      _id: { $ne: req.user._id },
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: coordinates
          },
          $maxDistance: parseInt(maxDistance)
        }
      }
    };
    
    // Filter by verification if requested
    if (verifiedOnly === 'true') {
      query.verified = true;
      query.verificationStatus = 'approved';
    }
    
    const users = await User.find(query)
      .select('name profilePicture bio location verified rating')
      .limit(20);
    
    res.json({
      success: true,
      count: users.length,
      users: users,
      yourLocation: coordinates
    });
  } catch (error) {
    console.error('Error fetching nearby users:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

// Get user statistics
router.get('/stats/:userId?', auth, async (req, res) => {
  try {
    const userId = req.params.userId || req.user._id;
    
    const user = await User.findById(userId)
      .select('exchangesCompleted rating verified verificationStatus createdAt');
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        error: 'User not found' 
      });
    }
    
    // You can add more stats here like post count, etc.
    res.json({
      success: true,
      stats: {
        exchangesCompleted: user.exchangesCompleted,
        rating: user.rating,
        verified: user.verified,
        memberSince: user.createdAt,
        verificationStatus: user.verificationStatus
      }
    });
  } catch (error) {
    console.error('Error fetching user stats:', error);
    res.status(500).json({ 
      success: false,
      error: error.message 
    });
  }
});

module.exports = router;