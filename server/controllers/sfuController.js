
const mediasoup = require('mediasoup');
const config = require('../config/mediasoupConfig');

let worker;
let router;
const transports = new Map(); // [socketId, transport]
const producers = new Map(); // [socketId, { kind, producer }]
const consumers = new Map(); // [socketId, consumer]

const startMediasoup = async () => {
  try {
    worker = await mediasoup.createWorker(config.worker);
    
    worker.on('died', () => {
      console.error('Mediasoup Worker died, exiting...');
      process.exit(1);
    });

    router = await worker.createRouter({ mediaCodecs: config.router.mediaCodecs });
    console.log('Mediasoup Worker & Router started');
  } catch (err) {
    console.error('Failed to start Mediasoup:', err);
  }
};

// --- Socket Handlers ---

const handleSocketConnection = (socket, io) => {
  
  // 1. Get Router Capabilities
  socket.on('getRouterRtpCapabilities', (callback) => {
    callback(router.rtpCapabilities);
  });

  // 2. Create Transport (Send or Recv)
  socket.on('createWebRtcTransport', async ({ sender }, callback) => {
    try {
      const transport = await router.createWebRtcTransport(config.webRtcTransport);
      
      // Save transport info
      transports.set(transport.id, transport);

      transport.on('dtlsstatechange', (dtlsState) => {
        if (dtlsState === 'closed') transport.close();
      });

      // Pass params back to client
      callback({
        params: {
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
        }
      });
    } catch (error) {
      console.error(error);
      callback({ error: error.message });
    }
  });

  // 3. Connect Transport
  socket.on('transport-connect', async ({ id, dtlsParameters }) => {
    const transport = transports.get(id);
    if (transport) {
      await transport.connect({ dtlsParameters });
    }
  });

  // 4. Produce (Send Media)
  socket.on('transport-produce', async ({ id, kind, rtpParameters }, callback) => {
    const transport = transports.get(id);
    if (transport) {
      const producer = await transport.produce({ kind, rtpParameters });
      
      // Store producer
      producers.set(socket.id + kind, producer); // Simple key for demo

      // Announce to everyone in room that a new producer exists
      socket.broadcast.emit('new-producer', { producerId: producer.id, socketId: socket.id, kind });

      producer.on('transportclose', () => {
        console.log('Producer transport closed');
        producer.close();
      });

      producer.on('close', () => {
        console.log('Producer closed');
      });

      callback({ id: producer.id });
    }
  });

  // 5. Consume (Receive Media)
  socket.on('transport-recv-consume', async ({ rtpCapabilities, producerId, transportId }, callback) => {
      if (!router.canConsume({ producerId, rtpCapabilities })) {
        console.warn('Cannot consume');
        return;
      }
      
      const transport = transports.get(transportId);
      
      if(transport) {
          const consumer = await transport.consume({
            producerId,
            rtpCapabilities,
            paused: true, // Start paused
          });
          
          consumers.set(consumer.id, consumer);

          // Handle consumer closure
          consumer.on('transportclose', () => {
              // transport closed
          });
          
          consumer.on('producerclose', () => {
              socket.emit('consumer-closed', { consumerId: consumer.id });
              consumer.close();
              consumers.delete(consumer.id);
          });

          callback({
            params: {
              id: consumer.id,
              producerId,
              kind: consumer.kind,
              rtpParameters: consumer.rtpParameters,
            }
          });
          
          // Resume after creating
          await consumer.resume();
      }
  });
};

module.exports = { startMediasoup, handleSocketConnection };