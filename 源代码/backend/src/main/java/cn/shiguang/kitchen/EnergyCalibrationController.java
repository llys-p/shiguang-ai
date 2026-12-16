package cn.shiguang.kitchen;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/energy/calibrations")
class EnergyCalibrationController {
    record DecisionRequest(String action, EnergyCalibrationService.ReviewRequest currentInput) {}

    private final EnergyCalibrationService service;
    private final GuestIdentity identity;

    EnergyCalibrationController(EnergyCalibrationService service, GuestIdentity identity) {
        this.service = service; this.identity = identity;
    }

    @PostMapping("/review")
    EnergyCalibrationService.Review review(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody EnergyCalibrationService.ReviewRequest request) {
        return service.review(identity.owner(authorization), request);
    }

    @PostMapping("/{id}/decision")
    EnergyCalibrationService.Decision decide(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable String id, @RequestBody DecisionRequest request) {
        if (request == null || request.action() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择处理方式。");
        return service.decide(identity.owner(authorization), id, request.action(), request.currentInput());
    }

    @PostMapping("/reset")
    EnergyCalibrationService.Decision reset(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.reset(identity.owner(authorization));
    }

    @GetMapping("/current")
    EnergyCalibrationService.Current current(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.current(identity.owner(authorization));
    }

    @GetMapping("/history")
    java.util.List<EnergyCalibrationService.HistoryItem> history(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return service.history(identity.owner(authorization));
    }
}
