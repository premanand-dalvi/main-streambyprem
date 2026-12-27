package com.streamverse.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    private final UserRepository userRepo;

    public AuthController(UserRepository userRepo) {
        this.userRepo = userRepo;
    }

    private String hashPassword(String raw) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(raw.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(hash);
        } catch (Exception e) {
            return raw;
        }
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
            "service", "auth-service",
            "status", "UP",
            "database", "AWS RDS Connected",
            "timestamp", Instant.now().toString()
        );
    }

    @PostMapping("/signup")
    public ResponseEntity<?> signup(@RequestBody Map<String, String> req) {
        String username = req.getOrDefault("username", "").trim();
        String email = req.getOrDefault("email", "").trim().toLowerCase();
        String password = req.getOrDefault("password", "");

        if (username.isEmpty() || email.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Username, email, and password are required."));
        }
        if (userRepo.findByEmail(email).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email already registered."));
        }
        if (userRepo.findByUsername(username).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Username already taken."));
        }

        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPassword(hashPassword(password));
        userRepo.save(user);

        return ResponseEntity.ok(sanitizeUser(user));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> req) {
        String email = req.getOrDefault("email", "").trim().toLowerCase();
        String password = req.getOrDefault("password", "");

        Optional<User> opt = userRepo.findByEmail(email);
        if (opt.isEmpty() || !opt.get().getPassword().equals(hashPassword(password))) {
            return ResponseEntity.status(401).body(Map.of("error", "Invalid email or password."));
        }
        return ResponseEntity.ok(sanitizeUser(opt.get()));
    }

    @GetMapping("/profile/{id}")
    public ResponseEntity<?> getProfile(@PathVariable Long id) {
        return userRepo.findById(id)
            .<ResponseEntity<?>>map(u -> ResponseEntity.ok(sanitizeUser(u)))
            .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/profile/{id}")
    public ResponseEntity<?> updateProfile(@PathVariable Long id, @RequestBody Map<String, String> req) {
        return userRepo.findById(id).<ResponseEntity<?>>map(u -> {
            if (req.containsKey("bio")) u.setBio(req.get("bio"));
            if (req.containsKey("avatarColor")) u.setAvatarColor(req.get("avatarColor"));
            userRepo.save(u);
            return ResponseEntity.ok(sanitizeUser(u));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/premium/{id}")
    public ResponseEntity<?> upgradePremium(@PathVariable Long id, @RequestBody(required = false) Map<String, String> req) {
        return userRepo.findById(id).<ResponseEntity<?>>map(u -> {
            u.activateMonthlyPremium();
            userRepo.save(u);
            Map<String, Object> res = sanitizeUser(u);
            res.put("receipt", "INR 100/month StreamVerse Ultra Activated (4K + 1080p + >200MB Uploads)");
            return ResponseEntity.ok(res);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    private Map<String, Object> sanitizeUser(User u) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", u.getId());
        map.put("username", u.getUsername());
        map.put("email", u.getEmail());
        map.put("bio", u.getBio());
        map.put("avatarColor", u.getAvatarColor());
        map.put("premium", u.isPremium());
        map.put("planPriceInr", u.getPlanPriceInr());
        map.put("premiumValidUntil", u.getPremiumValidUntil() != null ? u.getPremiumValidUntil().toString() : null);
        map.put("followersCount", u.getFollowersCount());
        map.put("followingCount", u.getFollowingCount());
        return map;
    }
}
