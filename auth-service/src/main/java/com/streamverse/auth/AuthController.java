package com.streamverse.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    private final UserRepository userRepo;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String[] AVATAR_PALETTE = { "#d9a441", "#c81e2c", "#5b8a72", "#6b7ea4", "#b57c5e" };

    public AuthController(UserRepository userRepo) {
        this.userRepo = userRepo;
    }

    private String hashPassword(String raw) {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        String saltB64 = Base64.getEncoder().encodeToString(salt);
        return "v2$" + saltB64 + "$" + sha256(saltB64 + ":" + raw);
    }

    private boolean verifyPassword(String raw, String stored) {
        if (stored == null || stored.isEmpty()) return false;
        if (stored.startsWith("v2$")) {
            String[] parts = stored.split("\\$", 3);
            if (parts.length != 3) return false;
            String computed = sha256(parts[1] + ":" + raw);
            return MessageDigest.isEqual(
                    computed.getBytes(StandardCharsets.UTF_8),
                    parts[2].getBytes(StandardCharsets.UTF_8)
            );
        }
        // Backward compatibility with legacy unsalted SHA-256 accounts
        String legacy = sha256(raw);
        return MessageDigest.isEqual(
                legacy.getBytes(StandardCharsets.UTF_8),
                stored.getBytes(StandardCharsets.UTF_8)
        );
    }

    private String sha256(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(hash);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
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
        String displayName = req.getOrDefault("displayName", username).trim();
        String email = req.getOrDefault("email", "").trim().toLowerCase();
        String password = req.getOrDefault("password", "");

        if (username.isEmpty() || email.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Username, email, and password are required."));
        }
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 6 characters."));
        }
        if (userRepo.findByEmail(email).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email already registered."));
        }
        if (userRepo.findByUsername(username).isPresent()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Username already taken."));
        }

        User user = new User();
        user.setUsername(username);
        user.setDisplayName(displayName.isEmpty() ? username : displayName);
        user.setEmail(email);
        user.setPassword(hashPassword(password));
        user.setAvatarColor(AVATAR_PALETTE[RANDOM.nextInt(AVATAR_PALETTE.length)]);
        user.setPlan("FREE");
        user.setPlanName("Free Guest");
        user.setMaxResolution("720p");
        user.setMaxUploadMb(200);
        userRepo.save(user);

        return ResponseEntity.status(201).body(authResponse(user));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> req) {
        String email = req.getOrDefault("email", "").trim().toLowerCase();
        String password = req.getOrDefault("password", "");

        Optional<User> opt = userRepo.findByEmail(email);
        if (opt.isEmpty() || !verifyPassword(password, opt.get().getPassword())) {
            return ResponseEntity.status(401).body(Map.of("error", "Invalid email or password."));
        }
        return ResponseEntity.ok(authResponse(opt.get()));
    }

    @PostMapping("/logout")
    public Map<String, Object> logout() {
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        }
        Long userId = ((Number) claims.get("id")).longValue();
        return userRepo.findById(userId)
                .<ResponseEntity<?>>map(u -> ResponseEntity.ok(Map.of("user", sanitizeUser(u))))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "User not found")));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateOwnProfile(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> req
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Please sign in first."));
        }
        Long userId = ((Number) claims.get("id")).longValue();
        return userRepo.findById(userId).<ResponseEntity<?>>map(u -> {
            if (req.containsKey("displayName") && req.get("displayName") != null && !req.get("displayName").isBlank()) {
                u.setDisplayName(req.get("displayName").trim());
            }
            if (req.containsKey("bio")) {
                u.setBio(req.get("bio") != null ? req.get("bio").trim() : "");
            }
            if (req.containsKey("avatarColor") && req.get("avatarColor") != null && !req.get("avatarColor").isBlank()) {
                u.setAvatarColor(req.get("avatarColor").trim());
            }
            userRepo.save(u);
            return ResponseEntity.ok(authResponse(u));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/profile/{id}")
    public ResponseEntity<?> getProfile(@PathVariable Long id) {
        return userRepo.findById(id)
                .<ResponseEntity<?>>map(u -> ResponseEntity.ok(sanitizeUser(u)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/profile/{id}")
    public ResponseEntity<?> updateProfile(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> req
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null || ((Number) claims.get("id")).longValue() != id) {
            return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        }
        return userRepo.findById(id).<ResponseEntity<?>>map(u -> {
            if (req.containsKey("displayName")) u.setDisplayName(req.get("displayName"));
            if (req.containsKey("bio")) u.setBio(req.get("bio"));
            if (req.containsKey("avatarColor")) u.setAvatarColor(req.get("avatarColor"));
            userRepo.save(u);
            return ResponseEntity.ok(sanitizeUser(u));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/premium/{id}")
    public ResponseEntity<?> upgradePremium(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null || ((Number) claims.get("id")).longValue() != id) {
            return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        }
        return userRepo.findById(id).<ResponseEntity<?>>map(u -> {
            u.activateMonthlyPremium();
            userRepo.save(u);
            return ResponseEntity.ok(authResponse(u));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    static Map<String, Object> authResponse(User user) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", TokenUtil.sign(user));
        res.put("user", sanitizeUser(user));
        return res;
    }

    static Map<String, Object> sanitizeUser(User u) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", u.getId());
        map.put("username", u.getUsername());
        map.put("displayName", u.getEffectiveDisplayName());
        map.put("email", u.getEmail());
        map.put("bio", u.getBio());
        map.put("avatarColor", u.getAvatarColor());
        map.put("premium", u.isPremium());
        map.put("plan", u.getPlan());
        map.put("planName", u.getPlanName());
        map.put("planPriceInr", u.getPlanPriceInr());
        map.put("maxResolution", u.getMaxResolution());
        map.put("maxUploadMb", u.getMaxUploadMb());
        map.put("premiumValidUntil", u.getPremiumValidUntil() != null ? u.getPremiumValidUntil().toString() : null);
        map.put("followersCount", u.getFollowersCount());
        map.put("followingCount", u.getFollowingCount());
        return map;
    }
}
