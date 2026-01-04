
const os = require('os');

module.exports = {
  // Worker settings
  worker: {
    rtcMinPort: 2000,
    rtcMaxPort: 2020, // These must match your Docker/EC2 firewall
    logLevel: 'warn',
    logTags: [
      'info',
      'ice',
      'dtls',
      'rtp',
      'srtp',
      'rtcp',
      // 'rtx',
      // 'bwe',
      // 'score',
      // 'simulcast',
      // 'svc'
    ],
  },
  // Router settings
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: {
          'x-google-start-bitrate': 1000
        }
      },
    ]
  },
  // WebRtcTransport settings
  webRtcTransport: {
    listenIps: [
      {
        ip: '0.0.0.0',
        announcedIp: process.env.PUBLIC_IP || '127.0.0.1' // IMPORTANT: Must be your EC2 Public IP in prod
      }
    ],
    initialAvailableOutgoingBitrate: 1000000,
  }
};