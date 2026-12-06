package com.fieldops.backend.service;

import com.fieldops.backend.model.Notification;
import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.User;
import com.fieldops.backend.repository.NotificationRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Persists in-app notifications and honors per-user Email/SMS dispatch preferences.
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public record NotificationDto(
            Long id,
            Long ticketId,
            String title,
            String body,
            String category,
            String channel,
            boolean read,
            Instant createdAt
    ) {}

    @Transactional
    public void notifyUser(User user, RepairTicket ticket, String title, String body, String category) {
        if (user == null) {
            return;
        }
        String channel = resolvePreferredChannel(user);
        notificationRepository.save(Notification.builder()
                .user(user)
                .ticket(ticket)
                .title(title)
                .body(body)
                .category(category)
                .channel(channel)
                .readFlag(false)
                .build());

        if (user.isEmailAlertsEnabled() || user.isSmsAlertsEnabled()) {
            log.info("Queued {} notification for {} ({}): {}", channel, user.getEmail(), category, title);
        }
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listForUser(Long userId) {
        List<NotificationDto> items = notificationRepository.findTop30ByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(n -> new NotificationDto(
                        n.getId(),
                        n.getTicket() != null ? n.getTicket().getId() : null,
                        n.getTitle(),
                        n.getBody(),
                        n.getCategory(),
                        n.getChannel(),
                        n.isReadFlag(),
                        n.getCreatedAt()
                ))
                .toList();
        long unreadCount = notificationRepository.countByUserIdAndReadFlagFalse(userId);
        return Map.of(
                "unreadCount", unreadCount,
                "items", items
        );
    }

    @Transactional
    public NotificationDto markRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new EntityNotFoundException("Notification not found"));
        notification.setReadFlag(true);
        Notification saved = notificationRepository.save(notification);
        return new NotificationDto(
                saved.getId(),
                saved.getTicket() != null ? saved.getTicket().getId() : null,
                saved.getTitle(),
                saved.getBody(),
                saved.getCategory(),
                saved.getChannel(),
                saved.isReadFlag(),
                saved.getCreatedAt()
        );
    }

    @Transactional
    public Map<String, Object> markAllRead(Long userId) {
        List<Notification> unread = notificationRepository.findByUserIdAndReadFlagFalse(userId);
        unread.forEach(n -> n.setReadFlag(true));
        notificationRepository.saveAll(unread);
        return Map.of("markedRead", unread.size(), "unreadCount", 0);
    }

    private String resolvePreferredChannel(User user) {
        if (user.isEmailAlertsEnabled() && user.isSmsAlertsEnabled()) {
            return "IN_APP_EMAIL_SMS";
        }
        if (user.isEmailAlertsEnabled()) {
            return "IN_APP_EMAIL";
        }
        if (user.isSmsAlertsEnabled()) {
            return "IN_APP_SMS";
        }
        return "IN_APP";
    }
}
