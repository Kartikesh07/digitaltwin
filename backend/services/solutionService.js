const Groq = require("groq-sdk");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const SOLUTION_PROMPT = `You are an expert urban planner and crisis management specialist for Bangalore city. 
Given a specific urban issue/scenario, provide practical, actionable solutions.

Your response should be in JSON format with the following structure:
{
  "issue_summary": "Brief summary of the issue",
  "severity_assessment": "low/medium/high/critical",
  "immediate_actions": ["action1", "action2", ...],
  "short_term_solutions": ["solution1", "solution2", ...],
  "long_term_recommendations": ["recommendation1", "recommendation2", ...],
  "resources_required": ["resource1", "resource2", ...],
  "estimated_resolution_time": "timeframe",
  "stakeholders_involved": ["stakeholder1", "stakeholder2", ...],
  "success_metrics": ["metric1", "metric2", ...]
}

Be specific to Bangalore's infrastructure and context.`;

async function generateSolution(scenario) {
  try {
    const issueDescription = formatScenarioForAI(scenario);
    
    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content: SOLUTION_PROMPT,
        },
        {
          role: "user",
          content: `Generate solutions for this urban issue in Bangalore:\n\n${issueDescription}`,
        },
      ],
      temperature: 0.7,
      max_tokens: 2000,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error("No solution generated");
    }

    return JSON.parse(content);
  } catch (error) {
    console.error("Error generating solution:", error);
    throw error;
  }
}

function formatScenarioForAI(scenario) {
  let description = `Category: ${scenario.category || 'Urban Issue'}\n`;
  description += `Title: ${scenario.title || scenario.scenarioTitle || 'Unknown'}\n`;
  description += `Location: ${scenario.location || scenario.area || 'Bangalore'}\n`;
  description += `Description: ${scenario.description || scenario.scenarioDescription || ''}\n`;
  
  if (scenario.affectedPopulation) {
    description += `Affected Population: ${scenario.affectedPopulation}\n`;
  }
  
  if (scenario.metrics) {
    description += `Current Metrics: ${JSON.stringify(scenario.metrics)}\n`;
  }
  
  if (scenario.issues && scenario.issues.length > 0) {
    description += `Specific Issues:\n`;
    scenario.issues.forEach((issue, index) => {
      description += `${index + 1}. ${issue.title || issue}: ${issue.description || ''}\n`;
    });
  }
  
  return description;
}

module.exports = {
  generateSolution,
};
