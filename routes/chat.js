const express = require('express');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Post = require('../models/Post');
const User = require('../models/User');
const auth = require('../middleware/auth');
const router = express.Router();

// Start a new conversation (when clicking "Start Exchange")
router.post('/conversations/start', auth, async (req, res) => {
  try {
    console.log('Starting conversation with data:', req.body);
    
    const { postId, message } = req.body;
    
    if (!postId) {
      return res.status(400).json({ error: 'Post ID is required' });
    }

    // Get the post and its owner
    const post = await Post.findById(postId).populate('user');
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Check if user is trying to message themselves
    if (req.user._id.toString() === post.user._id.toString()) {
      return res.status(400).json({ error: 'You cannot start a conversation with yourself' });
    }

    // Check if conversation already exists
    let conversation = await Conversation.findOne({
      participants: { $all: [req.user._id, post.user._id] },
      post: postId
    })
    .populate('participants', 'name profilePicture isOnline lastSeen')
    .populate('post', 'title images')
    .populate('lastMessage');

    if (!conversation) {
      console.log('Creating new conversation...');
      // Create new conversation
      conversation = new Conversation({
        participants: [req.user._id, post.user._id],
        post: postId
      });
      await conversation.save();
      
      // Populate the conversation
      await conversation.populate('participants', 'name profilePicture isOnline lastSeen');
      await conversation.populate('post', 'title images');
    }

    let newMessage = null;

    // If there's an initial message, create it
    if (message && message.trim()) {
      console.log('Creating initial message...');
      newMessage = new Message({
        conversation: conversation._id,
        sender: req.user._id,
        content: message.trim()
      });
      await newMessage.save();
      await newMessage.populate('sender', 'name profilePicture');

      // Update conversation's last message
      conversation.lastMessage = newMessage._id;
      await conversation.save();

      // Populate the conversation again to include the new message
      await conversation.populate('lastMessage');
    }

    console.log('Conversation created successfully:', conversation._id);
    
    res.json({
      conversation,
      message: newMessage
    });
  } catch (error) {
    console.error('Error starting conversation:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get user conversations
router.get('/conversations', auth, async (req, res) => {
  try {
    const conversations = await Conversation.find({
      participants: req.user._id,
      isActive: true
    })
    .populate('participants', 'name profilePicture isOnline lastSeen')
    .populate('post', 'title images')
    .populate('lastMessage')
    .sort({ updatedAt: -1 });
    
    res.json(conversations);
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get messages for a conversation
router.get('/conversations/:conversationId/messages', auth, async (req, res) => {
  try {
    const messages = await Message.find({
      conversation: req.params.conversationId
    })
    .populate('sender', 'name profilePicture')
    .sort({ createdAt: 1 });
    
    res.json(messages);
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get a specific conversation
router.get('/conversations/:conversationId', auth, async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.conversationId,
      participants: req.user._id
    })
    .populate('participants', 'name profilePicture isOnline lastSeen')
    .populate('post', 'title images')
    .populate('lastMessage');

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.json(conversation);
  } catch (error) {
    console.error('Error fetching conversation:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;