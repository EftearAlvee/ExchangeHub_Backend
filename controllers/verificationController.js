const User = require('../models/User');
const axios = require('axios');

class VerificationController {
  // Simulated face verification (replace with actual API)
  static async verifyFace(req, res) {
    try {
      const { userId } = req.params;
      const { faceImage } = req.body; // Base64 encoded image
      
      // In production, use a real face recognition service
      // Example with AWS Rekognition:
      // const rekognition = new AWS.Rekognition();
      // const params = {
      //   SourceImage: { Bytes: Buffer.from(faceImage, 'base64') },
      //   TargetImage: { Bytes: Buffer.from(profileImage, 'base64') },
      //   SimilarityThreshold: 90
      // };
      // const result = await rekognition.compareFaces(params).promise();
      
      // For demo - simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const isMatch = Math.random() > 0.3; // 70% success rate
      
      if (isMatch) {
        await User.findByIdAndUpdate(userId, {
          verified: true,
          verificationStatus: 'approved',
          'verificationData.faceImage': faceImage,
          'verificationData.verifiedAt': new Date(),
          'verificationData.method': 'face'
        });
        
        return res.json({
          success: true,
          message: 'Face verification successful',
          confidence: 95.5
        });
      } else {
        await User.findByIdAndUpdate(userId, {
          verificationStatus: 'rejected'
        });
        
        return res.status(400).json({
          success: false,
          message: 'Face verification failed. Please try again.'
        });
      }
    } catch (error) {
      console.error('Verification error:', error);
      res.status(500).json({ error: 'Verification failed' });
    }
  }

  // Manual verification for admin (if needed)
  static async manualVerify(req, res) {
    try {
      const { userId } = req.params;
      const { status, notes } = req.body;
      
      const user = await User.findByIdAndUpdate(
        userId,
        {
          verified: status === 'approved',
          verificationStatus: status,
          'verificationData.verifiedAt': new Date(),
          'verificationData.method': 'manual',
          'verificationData.adminNotes': notes
        },
        { new: true }
      );
      
      res.json({
        success: true,
        message: `User verification ${status}`,
        user
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  // Get verification statistics
  static async getStats(req, res) {
    try {
      const totalUsers = await User.countDocuments();
      const verifiedUsers = await User.countDocuments({ verified: true });
      const pendingVerification = await User.countDocuments({ verificationStatus: 'pending' });
      
      res.json({
        totalUsers,
        verifiedUsers,
        pendingVerification,
        verificationRate: totalUsers > 0 ? (verifiedUsers / totalUsers * 100).toFixed(1) : 0
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = VerificationController;