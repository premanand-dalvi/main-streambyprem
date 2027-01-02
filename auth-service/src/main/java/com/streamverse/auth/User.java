package com.streamverse.auth;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    private String displayName;

    @Column(unique = true, nullable = false)
    private String email;

    @Column(nullable = false)
    private String password;

    private String bio = "Creator and film enthusiast on StreamVerse.";
    private String avatarColor = "#d9a441";

    private boolean premium = false;
    private String plan = "FREE";
    private String planName = "Free Guest";
    private int planPriceInr = 0;
    private String maxResolution = "720p";
    private int maxUploadMb = 200;
    private Instant premiumValidUntil;

    private int followersCount = 0;
    private int followingCount = 0;
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getDisplayName() { return displayName; }
    public String getEffectiveDisplayName() {
        return (displayName != null && !displayName.isBlank()) ? displayName : username;
    }
    public void setDisplayName(String displayName) { this.displayName = displayName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }
    public String getAvatarColor() { return avatarColor; }
    public void setAvatarColor(String avatarColor) { this.avatarColor = avatarColor; }
    public boolean isPremium() { return premium; }
    public void setPremium(boolean premium) { this.premium = premium; }
    public String getPlan() { return (plan != null && !plan.isBlank()) ? plan : "FREE"; }
    public void setPlan(String plan) { this.plan = plan; }
    public String getPlanName() { return (planName != null && !planName.isBlank()) ? planName : "Free Guest"; }
    public void setPlanName(String planName) { this.planName = planName; }
    public int getPlanPriceInr() { return planPriceInr; }
    public void setPlanPriceInr(int planPriceInr) { this.planPriceInr = planPriceInr; }
    public String getMaxResolution() { return (maxResolution != null && !maxResolution.isBlank()) ? maxResolution : "720p"; }
    public void setMaxResolution(String maxResolution) { this.maxResolution = maxResolution; }
    public int getMaxUploadMb() { return maxUploadMb > 0 ? maxUploadMb : 200; }
    public void setMaxUploadMb(int maxUploadMb) { this.maxUploadMb = maxUploadMb; }
    public Instant getPremiumValidUntil() { return premiumValidUntil; }
    public void setPremiumValidUntil(Instant premiumValidUntil) { this.premiumValidUntil = premiumValidUntil; }
    public int getFollowersCount() { return followersCount; }
    public void setFollowersCount(int followersCount) { this.followersCount = followersCount; }
    public int getFollowingCount() { return followingCount; }
    public void setFollowingCount(int followingCount) { this.followingCount = followingCount; }
    public Instant getCreatedAt() { return createdAt; }

    public void activatePlan(String planId, String name, int priceInr, String resolution, int uploadMb) {
        this.plan = planId;
        this.planName = name;
        this.planPriceInr = priceInr;
        this.maxResolution = resolution;
        this.maxUploadMb = uploadMb;
        this.premium = !"FREE".equalsIgnoreCase(planId);
        this.premiumValidUntil = this.premium ? Instant.now().plus(30, ChronoUnit.DAYS) : null;
    }

    public void activateMonthlyPremium() {
        activatePlan("PREMIUM", "Premium", 649, "4K", 2048);
    }
}
