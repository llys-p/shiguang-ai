package cn.shiguang.kitchen;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class EnergyCalculationServiceTest {
    private final EnergyCalculationService service = new EnergyCalculationService();

    private EnergyCalculationService.Input input(String sex, String activity, String goal) {
        return new EnergyCalculationService.Input(30, new BigDecimal("175"), new BigDecimal("70"),
                sex, activity, null, null, null, 3, 45, "STRENGTH", "MEDIUM", true,
                "none", goal, null, null, null);
    }

    @Test void usesAllEightAdultNasemEquationsWithoutPalMultiplier() {
        assertEquals(2553, service.calculate(input("male", "INACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2755, service.calculate(input("male", "LOW_ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2935, service.calculate(input("male", "ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(3227, service.calculate(input("male", "VERY_ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2195, service.calculate(input("female", "INACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2370, service.calculate(input("female", "LOW_ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2508, service.calculate(input("female", "ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(2768, service.calculate(input("female", "VERY_ACTIVE", "MAINTAIN")).tdeeKcal());
        assertEquals(1649, service.calculate(input("male", "INACTIVE", "MAINTAIN")).reeKcal());
        assertEquals(1483, service.calculate(input("female", "INACTIVE", "MAINTAIN")).reeKcal());
    }

    @Test void goalTargetsAreDeterministicAndMacrosReconcile() {
        var maintain = service.calculate(input("male", "INACTIVE", "MAINTAIN"));
        var lose = service.calculate(input("male", "INACTIVE", "WEIGHT"));
        var gain = service.calculate(input("male", "INACTIVE", "FITNESS"));
        var healthy = service.calculate(input("male", "INACTIVE", "BALANCE"));
        assertEquals(maintain.tdeeKcal(), maintain.targetKcal());
        assertEquals(2298, lose.targetKcal());
        assertEquals(2681, gain.targetKcal());
        assertEquals(maintain.targetKcal(), healthy.targetKcal());
        assertEquals(112, gain.proteinGrams());
        for (var result : new EnergyCalculationService.Result[]{maintain, lose, gain, healthy}) {
            assertEquals("READY", result.status());
            assertTrue(Math.abs(result.proteinGrams() * 4 + result.carbGrams() * 4
                    + result.fatGrams() * 9 - result.targetKcal()) <= 5);
            assertTrue(result.fiberGrams() > 0);
        }
    }

    @Test void incompleteOrProtectedProfilesNeverReceiveTargets() {
        var undisclosed = service.calculate(input("undisclosed", "INACTIVE", "WEIGHT"));
        assertEquals("RANGE_ONLY", undisclosed.status());
        assertNull(undisclosed.targetKcal());
        assertNotNull(undisclosed.tdeeLowKcal());
        var minor = new EnergyCalculationService.Input(18, new BigDecimal("175"), new BigDecimal("70"),
                "male", "INACTIVE", null, null, null, null, null, null, null, null, "none", "WEIGHT", null, null, null);
        assertEquals("UNSUPPORTED", service.calculate(minor).status());
        var missing = new EnergyCalculationService.Input(null, null, null, "male", null,
                null, null, null, null, null, null, null, null, "none", "WEIGHT", null, null, null);
        assertEquals("NEEDS_INPUT", service.calculate(missing).status());
        var unconfirmedSpecial = new EnergyCalculationService.Input(30, new BigDecimal("175"), new BigDecimal("70"),
                "male", "INACTIVE", null, null, null, null, null, null, null, null, null, "WEIGHT", null, null, null);
        var unconfirmedResult = service.calculate(unconfirmedSpecial);
        assertEquals("NEEDS_INPUT", unconfirmedResult.status());
        assertNull(unconfirmedResult.targetKcal());
        var care = new EnergyCalculationService.Input(30, new BigDecimal("175"), new BigDecimal("70"),
                "male", "INACTIVE", null, null, null, null, null, null, null, null, "care", "FITNESS", null, null, null);
        assertEquals("UNSUPPORTED", service.calculate(care).status());
    }

    @Test void questionnaireIsOnlyLowConfidenceAndInputIsValidated() {
        var input = new EnergyCalculationService.Input(30, new BigDecimal("175"), new BigDecimal("70"),
                "female", null, true, 3000, "LOW", 0, 0, "NONE", "LOW", false,
                "none", "MAINTAIN", null, null, null);
        var result = service.calculate(input);
        assertEquals("INACTIVE", result.activityLevel());
        assertEquals("LOW", result.confidence());
        assertThrows(IllegalArgumentException.class, () -> service.calculate(new EnergyCalculationService.Input(
                30, new BigDecimal("1.75"), new BigDecimal("70"), "male", "INACTIVE",
                null, null, null, null, null, null, null, null, "none", "WEIGHT", null, null, null)));
    }
}
