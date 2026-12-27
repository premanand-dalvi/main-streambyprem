package com.streamverse.video;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/videos")
@CrossOrigin(origins = "*")
public class VideoController {

    private final VideoRepository videoRepo;

    @Value("${app.storage.dir:/app/uploads}")
    private String storageDir;

    public VideoController(VideoRepository videoRepo) {
        this.videoRepo = videoRepo;
    }

    @PostConstruct
    public void init() throws IOException {
        Files.createDirectories(Paths.get(storageDir));
        if (videoRepo.count() == 0) {
            seedDemoVideos();
        }
    }

    private void seedDemoVideos() {
        VideoItem v1 = new VideoItem();
        v1.setOwnerId(1L);
        v1.setOwnerUsername("premanand_cloud");
        v1.setTitle("AWS EKS & Terraform Zero-to-Hero Production Architecture");
        v1.setDescription("Full walkthrough of VPC, EKS worker node autoscaling, Ingress-NGINX, and RDS integration.");
        v1.setFormatType("NETFLIX");
        v1.setVisibility("PUBLIC");
        v1.setFileSizeMb(480.0);
        v1.setMaxResolution("4K");
        v1.setVideoUrl("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4");
        v1.setBannerGradient("linear-gradient(135deg, #4a0e2e, #2563eb)");
        v1.setViews(14200);
        v1.setLikes(1890);
        v1.getComments().add("@devops_pune: Cleanest EKS architecture breakdown!");
        videoRepo.save(v1);

        VideoItem v2 = new VideoItem();
        v2.setOwnerId(1L);
        v2.setOwnerUsername("premanand_cloud");
        v2.setTitle("60-Sec Kubernetes Pod CrashLoopBackOff Fix #Shorts");
        v2.setDescription("Quick vertical reel showing kubectl describe + logs debugging.");
        v2.setFormatType("REEL");
        v2.setVisibility("PUBLIC");
        v2.setFileSizeMb(42.5);
        v2.setMaxResolution("1080p");
        v2.setVideoUrl("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4");
        v2.setBannerGradient("linear-gradient(135deg, #ec4899, #f97316)");
        v2.setViews(9400);
        v2.setLikes(1120);
        videoRepo.save(v2);

        VideoItem v3 = new VideoItem();
        v3.setOwnerId(2L);
        v3.setOwnerUsername("cyber_cinema");
        v3.setTitle("Neon Horizons: Cyberpunk Original Short Film (4K HDR)");
        v3.setDescription("Exclusive StreamVerse Original thriller available in 480p/720p Free and 1080p/4K Premium.");
        v3.setFormatType("YOUTUBE");
        v3.setVisibility("PUBLIC");
        v3.setFileSizeMb(620.0);
        v3.setMaxResolution("4K");
        v3.setVideoUrl("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4");
        v3.setBannerGradient("linear-gradient(135deg, #7a1647, #c084fc)");
        v3.setViews(28500);
        v3.setLikes(3410);
        videoRepo.save(v3);
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
            "service", "video-service",
            "status", "UP",
            "database", "AWS RDS Connected",
            "timestamp", Instant.now().toString()
        );
    }

    @GetMapping
    public List<VideoItem> listPublicVideos(@RequestParam(required = false) String format) {
        List<VideoItem> all = videoRepo.findByVisibilityOrderByCreatedAtDesc("PUBLIC");
        if (format != null && !format.equalsIgnoreCase("ALL")) {
            return all.stream().filter(v -> v.getFormatType().equalsIgnoreCase(format)).toList();
        }
        return all;
    }

    @GetMapping("/user/{ownerId}")
    public List<VideoItem> listUserVideos(@PathVariable Long ownerId) {
        return videoRepo.findByOwnerIdOrderByCreatedAtDesc(ownerId);
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadVideo(
            @RequestParam("file") MultipartFile file,
            @RequestParam("title") String title,
            @RequestParam(value = "description", defaultValue = "") String description,
            @RequestParam(value = "formatType", defaultValue = "YOUTUBE") String formatType,
            @RequestParam(value = "visibility", defaultValue = "PUBLIC") String visibility,
            @RequestParam("ownerId") Long ownerId,
            @RequestParam("ownerUsername") String ownerUsername,
            @RequestParam(value = "isPremium", defaultValue = "false") boolean isPremium
    ) throws IOException {
        double sizeMb = file.getSize() / (1024.0 * 1024.0);

        // Enforce 200 MB limit for Free users
        if (sizeMb > 200.0 && !isPremium) {
            return ResponseEntity.status(403).body(Map.of(
                "error", String.format("File size is %.1f MB. Free users can upload up to 200 MB. Upgrade to Premium (₹100/month) for larger uploads!", sizeMb)
            ));
        }

        String safeFilename = System.currentTimeMillis() + "_" + Objects.requireNonNull(file.getOriginalFilename()).replaceAll("[^a-zA-Z0-9._-]", "_");
        Path targetPath = Paths.get(storageDir).resolve(safeFilename);
        Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);

        VideoItem item = new VideoItem();
        item.setOwnerId(ownerId);
        item.setOwnerUsername(ownerUsername);
        item.setTitle(title);
        item.setDescription(description);
        item.setFormatType(formatType.toUpperCase());
        item.setVisibility(visibility.toUpperCase());
        item.setFileSizeMb(Math.round(sizeMb * 10.0) / 10.0);
        item.setMaxResolution(isPremium ? "4K" : "720p");
        item.setVideoUrl("/api/videos/stream/" + safeFilename);
        item.setBannerGradient("linear-gradient(135deg, #f97316, #ec4899, #2563eb)");

        return ResponseEntity.ok(videoRepo.save(item));
    }

    @GetMapping("/stream/{filename:.+}")
    public ResponseEntity<Resource> streamFile(@PathVariable String filename,
                                               @RequestParam(value = "quality", defaultValue = "720p") String quality,
                                               @RequestParam(value = "isPremium", defaultValue = "false") boolean isPremium) throws IOException {
        if ((quality.equalsIgnoreCase("1080p") || quality.equalsIgnoreCase("4K")) && !isPremium) {
            return ResponseEntity.status(403).build();
        }
        Path file = Paths.get(storageDir).resolve(filename);
        Resource resource = new UrlResource(file.toUri());
        if (!resource.exists()) return ResponseEntity.notFound().build();

        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType("video/mp4"))
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + resource.getFilename() + "\"")
            .body(resource);
    }

    @GetMapping("/download/{id}")
    public ResponseEntity<?> downloadVideo(@PathVariable Long id,
                                           @RequestParam(value = "quality", defaultValue = "720p") String quality,
                                           @RequestParam(value = "isPremium", defaultValue = "false") boolean isPremium) throws IOException {
        if ((quality.equalsIgnoreCase("1080p") || quality.equalsIgnoreCase("4K")) && !isPremium) {
            return ResponseEntity.status(403).body(Map.of(
                "error", "1080p and 4K downloads require StreamVerse Premium (₹100/month)."
            ));
        }
        Optional<VideoItem> opt = videoRepo.findById(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        VideoItem v = opt.get();
        if (v.getVideoUrl().startsWith("http")) {
            return ResponseEntity.ok(Map.of("downloadUrl", v.getVideoUrl(), "quality", quality));
        }
        String filename = v.getVideoUrl().replace("/api/videos/stream/", "");
        Path file = Paths.get(storageDir).resolve(filename);
        Resource resource = new UrlResource(file.toUri());
        return ResponseEntity.ok()
            .contentType(MediaType.APPLICATION_OCTET_STREAM)
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
            .body(resource);
    }

    @PatchMapping("/{id}/visibility")
    public ResponseEntity<?> toggleVisibility(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            String vis = body.getOrDefault("visibility", v.getVisibility().equals("PUBLIC") ? "PRIVATE" : "PUBLIC");
            v.setVisibility(vis.toUpperCase());
            return ResponseEntity.ok(videoRepo.save(v));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/like")
    public ResponseEntity<?> likeVideo(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setLikes(v.getLikes() + 1);
            return ResponseEntity.ok(videoRepo.save(v));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/view")
    public ResponseEntity<?> incrementView(@PathVariable Long id) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            v.setViews(v.getViews() + 1);
            return ResponseEntity.ok(videoRepo.save(v));
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/comment")
    public ResponseEntity<?> addComment(@PathVariable Long id, @RequestBody Map<String, String> body) {
        return videoRepo.findById(id).<ResponseEntity<?>>map(v -> {
            String author = body.getOrDefault("username", "User");
            String text = body.getOrDefault("text", "");
            if (!text.isBlank()) {
                v.getComments().add("@" + author + ": " + text);
                videoRepo.save(v);
            }
            return ResponseEntity.ok(v);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
