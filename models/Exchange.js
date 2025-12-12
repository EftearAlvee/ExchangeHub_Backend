const mongoose = require('mongoose');

const exchangeSchema = new mongoose.Schema({
  post: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post',
    required: true
  },
  buyer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  selectedBooth: {
    name: String,
    location: String,
    coordinates: {
      lat: Number,
      lng: Number
    },
    address: String
  },
  meetingTime: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'completed', 'cancelled'],
    default: 'pending'
  },
  invoiceToken: {
    type: String,
    unique: true
  },
  sellerConfirmed: {
    type: Boolean,
    default: false
  },
  buyerConfirmed: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Exchange', exchangeSchema);