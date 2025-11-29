const express = require("express");
const router = express.Router();
const { generateScenario } = require("../services/scenarioService");
const { generateSolution } = require("../services/solutionService");

// ...existing code...

// Add this new route after existing routes
router.post("/solution", async (req, res) => {
  try {
    const { scenario } = req.body;

    if (!scenario) {
      return res.status(400).json({
        success: false,
        error: "Scenario data is required",
      });
    }

    const solution = await generateSolution(scenario);

    res.json({
      success: true,
      solution,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Solution generation error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to generate solution",
      details: error.message,
    });
  }
});

module.exports = router;