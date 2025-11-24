const express = require('express');
const Post = require('../models/Post');
const auth = require('../middleware/auth');
const router = express.Router();

// Get latest posts
router.get('/latest', async (req, res) => {
  try {
    const posts = await Post.find({ isActive: true })
      .populate('user', 'name profilePicture')
      .sort({ createdAt: -1 })
      .limit(20);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get recommended posts (based on location and category)
router.get('/recommended', auth, async (req, res) => {
  try {
    const user = req.user;
    const posts = await Post.aggregate([
      {
        $geoNear: {
          near: user.location,
          distanceField: "distance",
          maxDistance: 10000, // 10km
          spherical: true
        }
      },
      { $match: { isActive: true, user: { $ne: user._id } } },
      { $sample: { size: 10 } },
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' }
    ]);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create post
router.post('/', auth, async (req, res) => {
  try {
    const post = new Post({
      ...req.body,
      user: req.user._id
    });
    
    await post.save();
    await post.populate('user', 'name profilePicture');
    
    res.status(201).json(post);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;