const express = require('express');
const Post = require('../models/Post');
const auth = require('../middleware/auth');
const { uploadPost } = require('../middleware/upload');
const router = express.Router();

// Create post with image upload
router.post('/', auth, uploadPost.array('images', 4), async (req, res) => {
  try {
    console.log('Files received:', req.files);
    console.log('Body received:', req.body);

    const imagePaths = req.files ? req.files.map(file => {
  // Log to see what's happening
  console.log('File info:', {
    filename: file.filename,
    path: file.path,
    destination: file.destination
  });
  // Return correct path based on where multer saves it
  return `/uploads/posts/${file.filename}`;
}) : [];
    
    // Create post with new fields
    const postData = {
      title: req.body.title,
      description: req.body.description,
      category: req.body.category,
      condition: req.body.condition,
      price: parseInt(req.body.price),
      exchangeFor: req.body.exchangeFor,
      images: imagePaths,
      location: {
        coordinates: [90.3563, 23.6850], // Default Dhaka coordinates
        address: req.body.location || 'Dhaka, Bangladesh'
      },
      user: req.user._id
    };

    // Add optional marketplace fields if they exist
    if (req.body.postType) postData.postType = req.body.postType;
    if (req.body.tags) postData.tags = JSON.parse(req.body.tags);
    if (req.body.exchangeValue) postData.exchangeValue = parseInt(req.body.exchangeValue);
    if (req.body.exchangeCategory) postData.exchangeCategory = req.body.exchangeCategory;
    if (req.body.exchangeCondition) postData.exchangeCondition = req.body.exchangeCondition;
    if (req.body.isNegotiable !== undefined) postData.isNegotiable = req.body.isNegotiable === 'true';
    if (req.body.status) postData.status = req.body.status;
    
    const post = new Post(postData);
    await post.save();
    await post.populate('user', 'name profilePicture');
    
    res.status(201).json(post);
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all posts for marketplace with advanced filtering
router.get('/marketplace', async (req, res) => {
  try {
    const {
      category,
      postType,
      condition,
      minPrice,
      maxPrice,
      location,
      search,
      sortBy = 'newest',
      page = 1,
      limit = 20,
      status = 'available'
    } = req.query;

    // Build query
    let query = { isActive: true, status: status };
    
    // Filter by post type
    if (postType && postType !== 'all') {
      query.postType = postType;
    }
    
    // Filter by category
    if (category && category !== 'all') {
      query.category = category;
    }
    
    // Filter by condition
    if (condition && condition !== 'all') {
      query.condition = condition;
    }
    
    // Filter by price range
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = parseInt(minPrice);
      if (maxPrice) query.price.$lte = parseInt(maxPrice);
    }
    
    // Filter by exchange value range
    if (postType === 'exchange' || postType === 'both') {
      const { minExchangeValue, maxExchangeValue } = req.query;
      if (minExchangeValue || maxExchangeValue) {
        query.exchangeValue = {};
        if (minExchangeValue) query.exchangeValue.$gte = parseInt(minExchangeValue);
        if (maxExchangeValue) query.exchangeValue.$lte = parseInt(maxExchangeValue);
      }
    }
    
    // Search by title, description, or exchangeFor
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { exchangeFor: { $regex: search, $options: 'i' } },
        { tags: { $regex: search, $options: 'i' } }
      ];
    }

    // Location filter (simplified - can enhance with geospatial queries)
    if (location && location !== 'all') {
      query['location.address'] = { $regex: location, $options: 'i' };
    }

    // Parse pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Build sort object
    let sort = {};
    switch (sortBy) {
      case 'price-low':
        sort.price = 1;
        break;
      case 'price-high':
        sort.price = -1;
        break;
      case 'oldest':
        sort.createdAt = 1;
        break;
      case 'views':
        sort.views = -1;
        break;
      case 'interest':
        sort.interestCount = -1;
        break;
      case 'exchange-priority':
        // Show exchange posts first, then sort by date
        sort.postType = -1;
        sort.createdAt = -1;
        break;
      case 'rating':
        sort.rating = -1;
        break;
      default: // 'newest'
        sort.createdAt = -1;
    }

    // Execute query with pagination
    const posts = await Post.find(query)
      .populate('user', 'name profilePicture rating ratingCount')
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    // Get total count for pagination
    const total = await Post.countDocuments(query);

    res.json({
      posts,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(total / limitNum),
        totalItems: total,
        itemsPerPage: limitNum
      },
      filters: {
        postType: postType || 'all',
        category: category || 'all',
        condition: condition || 'all',
        search: search || '',
        sortBy
      }
    });
  } catch (error) {
    console.error('Error fetching marketplace posts:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get exchange-only posts
router.get('/exchange', async (req, res) => {
  try {
    const posts = await Post.find({ 
      isActive: true, 
      status: 'available',
      $or: [
        { postType: 'exchange' },
        { postType: 'both' }
      ]
    })
    .populate('user', 'name profilePicture rating')
    .sort({ createdAt: -1 })
    .limit(50);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get sale-only posts
router.get('/sale', async (req, res) => {
  try {
    const posts = await Post.find({ 
      isActive: true, 
      status: 'available',
      $or: [
        { postType: 'sale' },
        { postType: 'both' }
      ]
    })
    .populate('user', 'name profilePicture rating')
    .sort({ createdAt: -1 })
    .limit(50);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get latest posts (keep existing)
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

// Get single post with views increment
router.get('/:id', async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('user', 'name profilePicture rating ratingCount')
      .populate('interestedUsers', 'name profilePicture');
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    // Increment views
    await post.incrementViews();
    
    res.json(post);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get posts by category
router.get('/category/:category', async (req, res) => {
  try {
    const posts = await Post.find({ 
      category: req.params.category,
      isActive: true,
      status: 'available'
    })
    .populate('user', 'name profilePicture')
    .sort({ createdAt: -1 })
    .limit(50);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's posts
router.get('/user/:userId', auth, async (req, res) => {
  try {
    const posts = await Post.find({ 
      user: req.params.userId,
      isActive: true 
    })
    .populate('user', 'name profilePicture')
    .sort({ createdAt: -1 });
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update post
router.put('/:id', auth, uploadPost.array('images', 4), async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    // Check ownership
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    // Update fields
    const updates = req.body;
    if (updates.price) updates.price = parseInt(updates.price);
    if (updates.exchangeValue) updates.exchangeValue = parseInt(updates.exchangeValue);
    
    // Handle images if uploaded
    if (req.files && req.files.length > 0) {
      updates.images = req.files.map(file => `/uploads/posts/${file.filename}`);    
      }
    
    Object.keys(updates).forEach(key => {
      post[key] = updates[key];
    });
    
    await post.save();
    await post.populate('user', 'name profilePicture');
    
    res.json(post);
  } catch (error) {
    console.error('Error updating post:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete post (soft delete)
router.delete('/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }
    
    // Check ownership
    if (post.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    // Soft delete
    post.isActive = false;
    await post.save();
    
    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add interest to post (keep existing)
router.post('/:postId/interest', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Initialize arrays if they don't exist
    if (!post.interestCount) post.interestCount = 0;
    if (!post.interestedUsers) post.interestedUsers = [];

    const hasInterested = post.interestedUsers.some(
      userId => userId.toString() === req.user._id.toString()
    );
    
    if (hasInterested) {
      // Remove interest
      post.interestCount = Math.max(0, post.interestCount - 1);
      post.interestedUsers = post.interestedUsers.filter(
        userId => userId.toString() !== req.user._id.toString()
      );
    } else {
      // Add interest
      post.interestCount += 1;
      post.interestedUsers.push(req.user._id);
    }

    await post.save();
    
    res.json({
      interestCount: post.interestCount,
      interested: !hasInterested
    });
  } catch (error) {
    console.error('Error updating interest:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get trending posts (most viewed/interested)
router.get('/trending/feed', async (req, res) => {
  try {
    const posts = await Post.find({ 
      isActive: true, 
      status: 'available',
      isFeatured: true 
    })
    .populate('user', 'name profilePicture rating')
    .sort({ views: -1, interestCount: -1 })
    .limit(10);
    
    res.json(posts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get categories for filtering
router.get('/categories/list', async (req, res) => {
  try {
    const categories = await Post.distinct('category', { isActive: true });
    const exchangeCategories = await Post.distinct('exchangeCategory', { 
      isActive: true,
      exchangeCategory: { $ne: '', $exists: true }
    });
    
    res.json({
      categories: categories.filter(Boolean).sort(),
      exchangeCategories: exchangeCategories.filter(Boolean).sort()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get locations for filtering
router.get('/locations/list', async (req, res) => {
  try {
    const locations = await Post.distinct('location.address', { 
      isActive: true,
      'location.address': { $ne: '', $exists: true }
    });
    
    res.json(locations.filter(Boolean).sort());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;