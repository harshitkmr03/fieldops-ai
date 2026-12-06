package com.fieldops.backend.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Manages Server-Sent Events (SSE) subscriptions per repair ticket.
 *
 * Why SSE instead of full-duplex WebSockets?
 *   Live map tracking is unidirectional (server -> browser). SSE works over plain HTTP/HTTPS,
 *   auto-reconnects natively in browsers via EventSource, and requires zero STOMP/broker setup
 *   on Render's free tier.
 */
@Service
public class RealtimeTelemetryService {

    private static final long SSE_TIMEOUT_MS = 30 * 60 * 1000L; // 30 minutes

    private final Map<Long, List<SseEmitter>> emittersByTicket = new ConcurrentHashMap<>();

    public SseEmitter subscribeToTicket(Long ticketId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByTicket.computeIfAbsent(ticketId, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeEmitter(ticketId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        // Send initial handshake event so the client knows the stream is live
        sendToEmitter(ticketId, emitter, "connected", Map.of("ticketId", ticketId));
        return emitter;
    }

    public void publishTicketEvent(Long ticketId, String eventName, Object payload) {
        List<SseEmitter> subscribers = emittersByTicket.get(ticketId);
        if (subscribers == null || subscribers.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : subscribers) {
            sendToEmitter(ticketId, emitter, eventName, payload);
        }
    }

    private void sendToEmitter(Long ticketId, SseEmitter emitter, String eventName, Object payload) {
        try {
            emitter.send(SseEmitter.event().name(eventName).data(payload));
        } catch (IOException | IllegalStateException ex) {
            removeEmitter(ticketId, emitter);
        }
    }

    private void removeEmitter(Long ticketId, SseEmitter emitter) {
        List<SseEmitter> subscribers = emittersByTicket.get(ticketId);
        if (subscribers != null) {
            subscribers.remove(emitter);
            if (subscribers.isEmpty()) {
                emittersByTicket.remove(ticketId);
            }
        }
    }

    @Scheduled(fixedDelay = 25000)
    public void sendHeartbeats() {
        emittersByTicket.forEach((ticketId, subscribers) -> {
            for (SseEmitter emitter : subscribers) {
                try {
                    emitter.send(SseEmitter.event().comment("keepalive"));
                } catch (IOException | IllegalStateException ex) {
                    removeEmitter(ticketId, emitter);
                }
            }
        });
    }
}
