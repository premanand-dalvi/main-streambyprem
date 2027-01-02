package com.streamverse.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/payments")
@CrossOrigin(origins = "*")
public class PaymentController {

    private final UserRepository userRepo;
    private static final Map<String, Map<String, Object>> PENDING_ORDERS = new ConcurrentHashMap<>();
    private static final Map<Long, List<Map<String, Object>>> RECEIPTS = new ConcurrentHashMap<>();

    private static final List<Map<String, Object>> PLANS = List.of(
            plan("FREE", "Free Guest", 0, "Free", "720p", 200, "Mobile & Browser", 1, 0,
                    "Sample open-license cinema and upload clips up to 200 MB.",
                    List.of("480p and 720p streaming on open titles", "1 screen at a time", "Upload clips up to 200 MB", "Personal watchlist, likes & comments")),
            plan("MOBILE", "Mobile", 149, "per month", "480p", 300, "Phone, Tablet", 1, 1,
                    "Good video quality for phones and tablets on the go.",
                    List.of("480p streaming on phones & tablets", "Watch on 1 device at a time", "Download videos on 1 device", "Upload clips up to 300 MB")),
            plan("BASIC", "Basic", 199, "per month", "720p", 500, "TV, Laptop, Phone, Tablet", 1, 1,
                    "Good HD streaming across all your favorite screens.",
                    List.of("720p HD video quality", "Watch on TV, laptop, phone & tablet", "1 supported device at a time", "Upload videos up to 500 MB")),
            plan("STANDARD", "Standard", 499, "per month", "1080p", 1024, "TV, Laptop, Phone, Tablet", 2, 2,
                    "Great Full HD clarity for duo watch nights and creators.",
                    List.of("1080p Full HD video quality", "Watch on 2 devices at the same time", "Download on 2 supported devices", "Upload videos up to 1 GB")),
            plan("PREMIUM", "Premium", 649, "per month", "4K", 2048, "TV, Laptop, Phone, Tablet", 4, 6,
                    "Our sharpest 4K Ultra HD cinema experience with spatial sound.",
                    List.of("4K Ultra HD + HDR streaming", "Watch on 4 devices at the same time", "Download on 6 supported devices", "Upload videos up to 2 GB"))
    );

    public PaymentController(UserRepository userRepo) {
        this.userRepo = userRepo;
    }

    private static Map<String, Object> plan(
            String id, String name, int priceInr, String billingCycle,
            String maxRes, int maxUploadMb, String devices, int screens, int downloads,
            String tagline, List<String> perks
    ) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", name);
        m.put("priceInr", priceInr);
        m.put("amountPaise", priceInr * 100);
        m.put("billingCycle", billingCycle);
        m.put("maxResolution", maxRes);
        m.put("maxUploadMb", maxUploadMb);
        m.put("devices", devices);
        m.put("screens", screens);
        m.put("downloads", downloads);
        m.put("tagline", tagline);
        m.put("perks", perks);
        return m;
    }

    private static Map<String, Object> findPlan(String planId) {
        if (planId == null) return null;
        return PLANS.stream()
                .filter(p -> planId.equalsIgnoreCase(String.valueOf(p.get("id"))))
                .findFirst()
                .orElse(null);
    }

    @GetMapping("/config")
    public Map<String, Object> config() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("mode", "SANDBOX");
        res.put("razorpayEnabled", false);
        res.put("merchantName", "StreamVerse");
        res.put("currency", "INR");
        res.put("plans", PLANS);
        return res;
    }

    @PostMapping("/create-order")
    public ResponseEntity<?> createOrder(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> req
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Please sign in to choose a plan."));
        }
        Map<String, Object> selected = findPlan(req.get("planId"));
        if (selected == null || "FREE".equals(selected.get("id"))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please choose a valid paid plan."));
        }

        String orderId = "ord_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        Map<String, Object> order = new LinkedHashMap<>();
        order.put("orderId", orderId);
        order.put("mode", "SANDBOX");
        order.put("planId", selected.get("id"));
        order.put("planName", selected.get("name"));
        order.put("amountInr", selected.get("priceInr"));
        order.put("amountPaise", selected.get("amountPaise"));
        order.put("currency", "INR");
        order.put("userId", ((Number) claims.get("id")).longValue());
        PENDING_ORDERS.put(orderId, order);

        return ResponseEntity.ok(order);
    }

    @PostMapping("/verify")
    public ResponseEntity<?> verify(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> req
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Please sign in first."));
        }
        Long userId = ((Number) claims.get("id")).longValue();
        String orderId = req.getOrDefault("orderId", "");
        Map<String, Object> order = PENDING_ORDERS.remove(orderId);
        if (order == null || !Objects.equals(order.get("userId"), userId)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Order not found or expired."));
        }
        Map<String, Object> selected = findPlan(String.valueOf(order.get("planId")));
        if (selected == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Invalid plan."));
        }

        Optional<User> opt = userRepo.findById(userId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "User not found."));
        }
        User u = opt.get();
        u.activatePlan(
                String.valueOf(selected.get("id")),
                String.valueOf(selected.get("name")),
                (Integer) selected.get("priceInr"),
                String.valueOf(selected.get("maxResolution")),
                (Integer) selected.get("maxUploadMb")
        );
        userRepo.save(u);

        Map<String, Object> receipt = new LinkedHashMap<>();
        receipt.put("id", "rcpt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        receipt.put("orderId", orderId);
        receipt.put("planId", selected.get("id"));
        receipt.put("planName", selected.get("name"));
        receipt.put("amountInr", selected.get("priceInr"));
        receipt.put("method", req.getOrDefault("method", "UPI"));
        receipt.put("status", "PAID");
        receipt.put("createdAt", Instant.now().toString());
        RECEIPTS.computeIfAbsent(userId, k -> Collections.synchronizedList(new ArrayList<>())).add(0, receipt);

        Map<String, Object> res = AuthController.authResponse(u);
        res.put("receipt", receipt);
        return ResponseEntity.ok(res);
    }

    @GetMapping("/history")
    public ResponseEntity<?> history(
            @RequestHeader(value = "Authorization", required = false) String authHeader
    ) {
        Map<String, Object> claims = TokenUtil.verify(authHeader);
        if (claims == null) {
            return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        }
        Long userId = ((Number) claims.get("id")).longValue();
        return ResponseEntity.ok(RECEIPTS.getOrDefault(userId, List.of()));
    }
}
