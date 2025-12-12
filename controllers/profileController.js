const User = require('../models/User');

const profileController = {
  // Get public profile
  getPublicProfile: async (req, res) => {
    try {
      const user = await User.findById(req.params.id)
        .select('name profilePicture bio location website interests socialLinks profileVisibility createdAt');
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      if (user.profileVisibility === 'private' && (!req.user || req.user._id.toString() !== user._id.toString())) {
        return res.status(403).json({ error: 'Profile is private' });
      }
      
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
  
  // Update profile
  updateProfile: async (req, res) => {
    try {
      const allowedUpdates = [
        'name', 'bio', 'website', 'phone', 'interests', 
        'socialLinks', 'profileVisibility'
      ];
      
      const updates = {};
      allowedUpdates.forEach(field => {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      });
      
      const user = await User.findByIdAndUpdate(
        req.user._id,
        { $set: updates },
        { new: true, runValidators: true }
      );
      
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
  
  // Update profile picture
  updateProfilePicture: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }
      
      const user = await User.findByIdAndUpdate(
        req.user._id,
        { 
          profilePicture: `/uploads/${req.file.filename}`
        },
        { new: true }
      );
      
      res.json({
        message: 'Profile picture updated successfully',
        profilePicture: user.profilePicture
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  },
  
  // Search users
  searchUsers: async (req, res) => {
    try {
      const { q, limit = 10 } = req.query;
      
      if (!q) {
        return res.status(400).json({ error: 'Search query is required' });
      }
      
      const users = await User.find(
        { $text: { $search: q } },
        { score: { $meta: "textScore" } }
      )
      .select('name profilePicture bio')
      .sort({ score: { $meta: "textScore" } })
      .limit(parseInt(limit));
      
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
};

module.exports = profileController;