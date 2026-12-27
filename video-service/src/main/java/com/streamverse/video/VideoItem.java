package com.streamverse.video;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "videos")
public class VideoItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long ownerId;
    private String ownerUsername;

    @Column(nullable = false)
    private String title;

    @Column(length = 1500)
    private String description;

    // YOUTUBE | REEL | NETFLIX
    private String formatType = "YOUTUBE";

    // PUBLIC | PRIVATE
    private String visibility = "PUBLIC";

    private double fileSizeMb;
    private String maxResolution = "4K";
    private String videoUrl;
    private String bannerGradient;

    private long views = 0;
    private long likes = 0;
    private boolean inWatchlist = false;

    @ElementCollection(fetch = FetchType.EAGER)
    private List<String> comments = new ArrayList<>();

    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public Long getOwnerId() { return ownerId; }
    public void setOwnerId(Long ownerId) { this.ownerId = ownerId; }
    public String getOwnerUsername() { return ownerUsername; }
    public void setOwnerUsername(String ownerUsername) { this.ownerUsername = ownerUsername; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getFormatType() { return formatType; }
    public void setFormatType(String formatType) { this.formatType = formatType; }
    public String getVisibility() { return visibility; }
    public void setVisibility(String visibility) { this.visibility = visibility; }
    public double getFileSizeMb() { return fileSizeMb; }
    public void setFileSizeMb(double fileSizeMb) { this.fileSizeMb = fileSizeMb; }
    public String getMaxResolution() { return maxResolution; }
    public void setMaxResolution(String maxResolution) { this.maxResolution = maxResolution; }
    public String getVideoUrl() { return videoUrl; }
    public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }
    public String getBannerGradient() { return bannerGradient; }
    public void setBannerGradient(String bannerGradient) { this.bannerGradient = bannerGradient; }
    public long getViews() { return views; }
    public void setViews(long views) { this.views = views; }
    public long getLikes() { return likes; }
    public void setLikes(long likes) { this.likes = likes; }
    public boolean isInWatchlist() { return inWatchlist; }
    public void setInWatchlist(boolean inWatchlist) { this.inWatchlist = inWatchlist; }
    public List<String> getComments() { return comments; }
    public void setComments(List<String> comments) { this.comments = comments; }
    public Instant getCreatedAt() { return createdAt; }
}
