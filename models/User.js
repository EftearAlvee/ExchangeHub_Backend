const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  googleId: {
    type: String,
    unique: true,
    sparse: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  name: {
    type: String,
    required: true
  },
  profilePicture: {
    type: String,
    default: ''
  },
  isOnline: {
    type: Boolean,
    default: false
  },
  lastSeen: {
    type: Date,
    default: Date.now
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      default: [0, 0]
    }
  },
  // ADD THESE NEW FIELDS FOR PROFILE:
  bio: {
    type: String,
    default: '',
    maxlength: 500
  },
  website: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    default: ''
  },
  interests: [{
    type: String
  }],
  // Social media links
  socialLinks: {
    facebook: { type: String, default: '' },
    twitter: { type: String, default: '' },
    instagram: { type: String, default: '' },
    linkedin: { type: String, default: '' }
  },
  // Privacy settings
  profileVisibility: {
    type: String,
    enum: ['public', 'friends', 'private'],
    default: 'public'
  },
  // ADD VERIFICATION FIELDS HERE:
  verified: {
    type: Boolean,
    default: false
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'unverified'],
    default: 'unverified'
  },
  verificationData: {
    faceImage: {
      type: String,
      default: ''
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    method: {
      type: String,
      enum: ['face', 'document', 'manual', null],
      default: null
    },
    adminNotes: {
      type: String,
      default: ''
    }
  },
  // User rating/reputation
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  // Total exchanges completed
  exchangesCompleted: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

userSchema.index({ location: '2dsphere' });
userSchema.index({ name: 'text', bio: 'text' }); // Add text search index

// Virtual for full name (if you want to split first/last name later)
userSchema.virtual('fullName').get(function() {
  return this.name;
});

// Virtual for verification badge
userSchema.virtual('isVerified').get(function() {
  return this.verified && this.verificationStatus === 'approved';
});

// Virtual for profile completeness percentage
userSchema.virtual('profileCompleteness').get(function() {
  let score = 0;
  let total = 0;
  
  // Profile picture
  total++;
  if (this.profilePicture) score++;
  
  // Bio
  total++;
  if (this.bio && this.bio.length > 0) score++;
  
  // Phone
  total++;
  if (this.phone && this.phone.length > 0) score++;
  
  // Interests
  total++;
  if (this.interests && this.interests.length > 0) score++;
  
  // Verification
  total++;
  if (this.verified) score++;
  
  return Math.round((score / total) * 100);
});

// Method to get public profile data
userSchema.methods.getPublicProfile = function() {
  const user = this.toObject();
  
  // Remove sensitive data
  delete user.googleId;
  delete user.email;
  delete user.__v;
  delete user.verificationData;
  delete user.phone; // Optional: remove phone if you want it private
  
  return user;
};

// Method to get private profile data (for user themselves)
userSchema.methods.getPrivateProfile = function() {
  const user = this.toObject();
  
  // Remove sensitive data but keep email and verification info
  delete user.googleId;
  delete user.__v;
  
  return user;
};

// Method to verify user
userSchema.methods.verifyUser = function(method = 'face', faceImage = '') {
  this.verified = true;
  this.verificationStatus = 'approved';
  this.verificationData = {
    faceImage: faceImage,
    verifiedAt: new Date(),
    method: method
  };
  return this.save();
};

// Method to reject verification
userSchema.methods.rejectVerification = function(notes = '') {
  this.verified = false;
  this.verificationStatus = 'rejected';
  if (notes) {
    this.verificationData.adminNotes = notes;
  }
  return this.save();
};

module.exports = mongoose.model('User', userSchema);