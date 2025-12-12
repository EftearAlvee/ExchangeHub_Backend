const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  images: [{
    type: String
  }],
  category: {
    type: String,
    required: true
  },
  condition: {
    type: String,
    enum: ['New', 'Like New', 'Good', 'Fair', 'Poor'],
    required: true
  },
  price: {
    type: Number,
    required: true
  },
  exchangeFor: {
    type: String,
    required: true
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      required: true
    },
    address: String
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  views: {
    type: Number,
    default: 0
  },
  interestCount: {
    type: Number,
    default: 0
  },
  interestedUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  
  // ADD THESE NEW FIELDS FOR MARKETPLACE
  postType: {
    type: String,
    enum: ['sale', 'exchange', 'both'],
    default: 'exchange' // Since your app focuses on exchanges
  },
  tags: [{
    type: String,
    trim: true
  }],
  exchangeValue: {
    type: Number,
    default: 0
  },
  exchangeCategory: {
    type: String,
    default: ''
  },
  exchangeCondition: {
    type: String,
    enum: ['New', 'Like New', 'Good', 'Fair', 'Poor', 'Any'],
    default: 'Any'
  },
  isNegotiable: {
    type: Boolean,
    default: true
  },
  status: {
    type: String,
    enum: ['available', 'pending', 'sold', 'exchanged'],
    default: 'available'
  },
  rating: {
    type: Number,
    min: 0,
    max: 5,
    default: 0
  },
  ratingCount: {
    type: Number,
    default: 0
  },
  // For featured or trending posts
  isFeatured: {
    type: Boolean,
    default: false
  },
  boostUntil: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

// Indexes for better query performance
postSchema.index({ location: '2dsphere' });
postSchema.index({ createdAt: -1 });
postSchema.index({ postType: 1, createdAt: -1 });
postSchema.index({ category: 1 });
postSchema.index({ status: 1 });
postSchema.index({ isFeatured: 1, createdAt: -1 });
postSchema.index({ price: 1 });
postSchema.index({ exchangeValue: 1 });

// Virtual for exchange-specific display
postSchema.virtual('displayPrice').get(function() {
  if (this.postType === 'exchange') {
    return `Exchange for: ${this.exchangeFor}`;
  }
  return `৳${this.price}`;
});

// Virtual for formatted address
postSchema.virtual('formattedLocation').get(function() {
  if (this.location && this.location.address) {
    return this.location.address.split(',')[0]; // Get first part of address
  }
  return 'Location not specified';
});

// Method to increment views
postSchema.methods.incrementViews = async function() {
  this.views += 1;
  await this.save();
};

// Method to add interest
postSchema.methods.addInterest = async function(userId) {
  if (!this.interestedUsers.includes(userId)) {
    this.interestedUsers.push(userId);
    this.interestCount += 1;
    await this.save();
  }
};

// Method to remove interest
postSchema.methods.removeInterest = async function(userId) {
  const index = this.interestedUsers.indexOf(userId);
  if (index > -1) {
    this.interestedUsers.splice(index, 1);
    this.interestCount -= 1;
    await this.save();
  }
};

// Method to update rating
postSchema.methods.updateRating = async function(newRating) {
  const totalRating = (this.rating * this.ratingCount) + newRating;
  this.ratingCount += 1;
  this.rating = totalRating / this.ratingCount;
  await this.save();
};

// Pre-save middleware to set exchange value
postSchema.pre('save', function(next) {
  if (this.postType === 'exchange' && !this.exchangeValue) {
    this.exchangeValue = this.price; // Default exchange value is the price
  }
  next();
});

module.exports = mongoose.model('Post', postSchema);