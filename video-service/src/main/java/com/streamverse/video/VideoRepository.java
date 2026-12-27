package com.streamverse.video;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VideoRepository extends JpaRepository<VideoItem, Long> {
    List<VideoItem> findByVisibilityOrderByCreatedAtDesc(String visibility);
    List<VideoItem> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);
}
