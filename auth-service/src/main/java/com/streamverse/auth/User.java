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

    @Column(unique = true, nullable = false)
    private String email;

    @Column(nullable = false)
    private String password;

    private String bio = "Creator on StreamVerse | Shorts, Cinema & Live";
    private String avatarColor = "#ec4899";

    private boolean premium = false;
    private int planPriceInr = 0;
    private Instant premiumValidUntil;

    private int followersCount = 128;
    private int followingCount = 64;
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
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
    public int getPlanPriceInr() { return planPriceInr; }
    public void setPlanPriceInr(int planPriceInr) { this.planPriceInr = planPriceInr; }
    public Instant getPremiumValidUntil() { return premiumValidUntil; }
    public void setPremiumValidUntil(Instant premiumValidUntil) { this.premiumValidUntil = premiumValidUntil; }
    public int getFollowersCount() { return followersCount; }
    public void setFollowersCount(int followersCount) { this.followersCount = followersCount; }
    public int getFollowingCount() { return followingCount; }
    public void setFollowingCount(int followingCount) { this.followingCount = followingCount; }
    public Instant getCreatedAt() { return createdAt; }

    public void activateMonthlyPremium() {
        this.premium = true;
        this.planPriceInr = 100;
        this.premiumValidUntil = Instant.now().plus(30, ChronoUnit.DAYS);
    }
}
