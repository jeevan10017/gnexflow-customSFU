import React, { useEffect, useRef, useState } from 'react';
import { Device } from 'mediasoup-client';
import socket from '../../utils/socket';

const CallManager = ({ roomId }) => {
    const deviceRef = useRef(null);
    const sendTransportRef = useRef(null);
    const recvTransportRef = useRef(null);
    const [remoteStreams, setRemoteStreams] = useState([]); // [{ id, stream }]

    useEffect(() => {
        const initMediasoup = async () => {
            deviceRef.current = new Device();

            // 1. Get Capabilities
            socket.emit('getRouterRtpCapabilities', async (rtpCapabilities) => {
                await deviceRef.current.load({ routerRtpCapabilities: rtpCapabilities });
                
                // 2. Create Send Transport (to publish camera)
                createSendTransport();
                
                // 3. Create Recv Transport (to consume others)
                createRecvTransport();
            });
        };

        // Listen for new people publishing
        socket.on('new-producer', ({ producerId, socketId, kind }) => {
           // Signal to consume this new producer
           consume(producerId);
        });

        initMediasoup();
        
        return () => {
            // Clean up transports...
        }
    }, []);

    const createSendTransport = () => {
        socket.emit('createWebRtcTransport', { sender: true }, async ({ params }) => {
            if (params.error) return console.error(params.error);

            sendTransportRef.current = deviceRef.current.createSendTransport(params);

            sendTransportRef.current.on('connect', ({ dtlsParameters }, callback, errback) => {
                socket.emit('transport-connect', { id: sendTransportRef.current.id, dtlsParameters });
                callback();
            });

            sendTransportRef.current.on('produce', async ({ kind, rtpParameters }, callback, errback) => {
                socket.emit('transport-produce', { id: sendTransportRef.current.id, kind, rtpParameters }, ({ id }) => {
                    callback({ id });
                });
            });

            // Start sending video
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            const track = stream.getVideoTracks()[0];
            await sendTransportRef.current.produce({ track });
        });
    };

    const createRecvTransport = () => {
        socket.emit('createWebRtcTransport', { sender: false }, async ({ params }) => {
             recvTransportRef.current = deviceRef.current.createRecvTransport(params);
             
             recvTransportRef.current.on('connect', ({ dtlsParameters }, callback, errback) => {
                socket.emit('transport-connect', { id: recvTransportRef.current.id, dtlsParameters });
                callback();
            });
        });
    };

    const consume = async (producerId) => {
         const { rtpCapabilities } = deviceRef.current;
         
         socket.emit('transport-recv-consume', { 
             rtpCapabilities, 
             producerId, 
             transportId: recvTransportRef.current.id 
         }, async ({ params }) => {
             const consumer = await recvTransportRef.current.consume({
                 id: params.id,
                 producerId: params.producerId,
                 kind: params.kind,
                 rtpParameters: params.rtpParameters,
             });
             
             const stream = new MediaStream();
             stream.addTrack(consumer.track);
             
             setRemoteStreams(prev => [...prev, { id: consumer.id, stream }]);
         });
    };

    return (
        <div className="video-grid">
           {/* Render Local Video here (not shown for brevity) */}
           {remoteStreams.map(s => (
               <video key={s.id} autoPlay playsInline ref={video => { if(video) video.srcObject = s.stream }} />
           ))}
        </div>
    );
};

export default CallManager;