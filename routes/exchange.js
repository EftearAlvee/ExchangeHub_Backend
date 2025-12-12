const express = require('express');
const Exchange = require('../models/Exchange');
const Post = require('../models/Post');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

// Start an exchange (select booth and send request)
router.post('/start', auth, async (req, res) => {
  try {
    const { postId, booth, meetingTime } = req.body;
    
    // Get the post
    const post = await Post.findById(postId).populate('user');
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Check if user is trying to exchange with themselves
    if (req.user._id.toString() === post.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot exchange with yourself' });
    }

    // Create exchange request
    const exchange = new Exchange({
      post: postId,
      buyer: req.user._id,
      seller: post.user._id,
      selectedBooth: booth,
      meetingTime: new Date(meetingTime)
    });

    await exchange.save();
    
    // Populate the exchange for response
    await exchange.populate('buyer', 'name profilePicture');
    await exchange.populate('seller', 'name profilePicture');
    await exchange.populate('post', 'title images price');

    res.status(201).json({
      message: 'Exchange request sent successfully',
      exchange
    });
  } catch (error) {
    console.error('Error starting exchange:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get exchange requests for a user - /user endpoint (for frontend compatibility)
router.get('/user', auth, async (req, res) => {
  try {
    const exchanges = await Exchange.find({
      $or: [
        { seller: req.user._id },
        { buyer: req.user._id }
      ]
    })
    .populate('buyer', 'name profilePicture')
    .populate('seller', 'name profilePicture')
    .populate('post', 'title images price')
    .sort({ createdAt: -1 });

    res.json({
      success: true,
      exchanges: exchanges,
      counts: {
        total: exchanges.length,
        pending: exchanges.filter(ex => ex.status === 'pending').length,
        accepted: exchanges.filter(ex => ex.status === 'accepted').length,
        completed: exchanges.filter(ex => ex.status === 'completed').length,
        rejected: exchanges.filter(ex => ex.status === 'rejected').length
      }
    });
  } catch (error) {
    console.error('Error fetching user exchanges:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Get exchange requests for a user - original endpoint
router.get('/my-requests', auth, async (req, res) => {
  try {
    const exchanges = await Exchange.find({
      $or: [
        { seller: req.user._id },
        { buyer: req.user._id }
      ]
    })
    .populate('buyer', 'name profilePicture')
    .populate('seller', 'name profilePicture')
    .populate('post', 'title images price')
    .sort({ createdAt: -1 });

    res.json({
      success: true,
      exchanges: exchanges,
      counts: {
        total: exchanges.length,
        pending: exchanges.filter(ex => ex.status === 'pending').length,
        accepted: exchanges.filter(ex => ex.status === 'accepted').length,
        completed: exchanges.filter(ex => ex.status === 'completed').length,
        rejected: exchanges.filter(ex => ex.status === 'rejected').length
      }
    });
  } catch (error) {
    console.error('Error fetching exchanges:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Accept exchange request
router.post('/:exchangeId/accept', auth, async (req, res) => {
  try {
    const exchange = await Exchange.findById(req.params.exchangeId)
      .populate('buyer', 'name profilePicture')
      .populate('seller', 'name profilePicture')
      .populate('post', 'title images price');

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Check if user is the seller
    if (exchange.seller._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Only seller can accept exchange requests' });
    }

    // Generate invoice token
    const invoiceToken = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    exchange.status = 'accepted';
    exchange.invoiceToken = invoiceToken;
    exchange.sellerConfirmed = true;

    await exchange.save();

    res.json({
      message: 'Exchange accepted successfully',
      exchange,
      invoiceToken
    });
  } catch (error) {
    console.error('Error accepting exchange:', error);
    res.status(500).json({ error: error.message });
  }
});

// Reject exchange request
router.post('/:exchangeId/reject', auth, async (req, res) => {
  try {
    const exchange = await Exchange.findById(req.params.exchangeId);

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Check if user is the seller
    if (exchange.seller._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Only seller can reject exchange requests' });
    }

    exchange.status = 'rejected';
    await exchange.save();

    res.json({
      message: 'Exchange rejected successfully',
      exchange
    });
  } catch (error) {
    console.error('Error rejecting exchange:', error);
    res.status(500).json({ error: error.message });
  }
});

// Complete exchange (both parties confirm)
router.post('/:exchangeId/complete', auth, async (req, res) => {
  try {
    const exchange = await Exchange.findById(req.params.exchangeId);

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Update confirmation based on user role
    if (req.user._id.toString() === exchange.seller.toString()) {
      exchange.sellerConfirmed = true;
    } else if (req.user._id.toString() === exchange.buyer.toString()) {
      exchange.buyerConfirmed = true;
    } else {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // If both confirmed, mark as completed
    if (exchange.sellerConfirmed && exchange.buyerConfirmed) {
      exchange.status = 'completed';
    }

    await exchange.save();

    res.json({
      message: 'Exchange confirmation updated',
      exchange
    });
  } catch (error) {
    console.error('Error completing exchange:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get single exchange details
router.get('/:exchangeId', auth, async (req, res) => {
  try {
    const exchange = await Exchange.findById(req.params.exchangeId)
      .populate('buyer', 'name profilePicture email')
      .populate('seller', 'name profilePicture email')
      .populate('post', 'title images price description condition location');

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Check if user is part of this exchange
    if (exchange.buyer._id.toString() !== req.user._id.toString() && 
        exchange.seller._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized to view this exchange' });
    }

    res.json({
      success: true,
      exchange
    });
  } catch (error) {
    console.error('Error fetching exchange details:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update exchange meeting details
router.put('/:exchangeId/meeting', auth, async (req, res) => {
  try {
    const { selectedBooth, meetingTime } = req.body;
    const exchange = await Exchange.findById(req.params.exchangeId);

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Check if user is part of this exchange
    if (exchange.buyer._id.toString() !== req.user._id.toString() && 
        exchange.seller._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Update meeting details
    if (selectedBooth) exchange.selectedBooth = selectedBooth;
    if (meetingTime) exchange.meetingTime = new Date(meetingTime);

    await exchange.save();

    res.json({
      message: 'Meeting details updated successfully',
      exchange
    });
  } catch (error) {
    console.error('Error updating meeting details:', error);
    res.status(500).json({ error: error.message });
  }
});

// Cancel exchange
router.post('/:exchangeId/cancel', auth, async (req, res) => {
  try {
    const exchange = await Exchange.findById(req.params.exchangeId);

    if (!exchange) {
      return res.status(404).json({ error: 'Exchange not found' });
    }

    // Check if user is part of this exchange and exchange is not completed
    if ((exchange.buyer._id.toString() !== req.user._id.toString() && 
         exchange.seller._id.toString() !== req.user._id.toString()) ||
        exchange.status === 'completed') {
      return res.status(403).json({ error: 'Not authorized or exchange already completed' });
    }

    exchange.status = 'cancelled';
    await exchange.save();

    res.json({
      message: 'Exchange cancelled successfully',
      exchange
    });
  } catch (error) {
    console.error('Error cancelling exchange:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get exchange statistics for dashboard
router.get('/stats/dashboard', auth, async (req, res) => {
  try {
    const userExchanges = await Exchange.find({
      $or: [
        { seller: req.user._id },
        { buyer: req.user._id }
      ]
    });

    const stats = {
      total: userExchanges.length,
      pending: userExchanges.filter(ex => ex.status === 'pending').length,
      accepted: userExchanges.filter(ex => ex.status === 'accepted').length,
      completed: userExchanges.filter(ex => ex.status === 'completed').length,
      rejected: userExchanges.filter(ex => ex.status === 'rejected').length,
      cancelled: userExchanges.filter(ex => ex.status === 'cancelled').length,
      // Sent vs Received
      sent: userExchanges.filter(ex => ex.buyer.toString() === req.user._id.toString()).length,
      received: userExchanges.filter(ex => ex.seller.toString() === req.user._id.toString()).length
    };

    // Recent exchanges (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    const recentExchanges = userExchanges.filter(ex => 
      ex.createdAt >= sevenDaysAgo
    ).length;

    stats.recentActivity = recentExchanges;

    res.json({
      success: true,
      stats
    });
  } catch (error) {
    console.error('Error fetching exchange stats:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Health check endpoint for exchanges
router.get('/health/status', (req, res) => {
  res.json({
    success: true,
    message: 'Exchange routes are working',
    timestamp: new Date().toISOString(),
    endpoints: [
      'POST /start',
      'GET /user',
      'GET /my-requests',
      'POST /:exchangeId/accept',
      'POST /:exchangeId/reject',
      'POST /:exchangeId/complete',
      'GET /:exchangeId',
      'PUT /:exchangeId/meeting',
      'POST /:exchangeId/cancel',
      'GET /stats/dashboard'
    ]
  });
});

module.exports = router;