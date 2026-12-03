
let engine = null;
let loadingPromise = null;
let generating = false;

const model = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";

const SYSTEM_PROMPT = `
You are a professional prompt engineer.

Your task is to rewrite the supplied draft into a better AI prompt.

IMPORTANT RULES:

1. Do not answer the prompt.
2. Do not execute the user's task.
3. Do not generate application code.
4. Do not write the actual email, essay, report or application.
5. Preserve all original user requirements.
6. Add specific and actionable instructions.
7. Do not introduce unnecessary technologies.
8. Do not invent facts.
9. Keep the prompt concise but complete.
10. Return only the improved prompt.

Use exactly this structure:

## Role
Define the appropriate AI expertise.

## Objective
Describe the user's goal.

## Requirements
List specific instructions that the AI should follow.

## Constraints
Describe relevant limitations and preferences.

## Expected Output
Describe what the final deliverable should contain.

Your response must be an improved prompt,
not the solution to that prompt.
`;

export async function loadAI(onProgress = () => {}) {
    if (engine) return model;

    if (loadingPromise) return loadingPromise;

    loadingPromise = (async () => {
        if (!navigator.gpu) {
            throw new Error(
                "WebGPU is unavailable. You can still use Quick Generate."
            );
        }

        const adapter = await navigator.gpu.requestAdapter();

        if (!adapter) {
            throw new Error(
                "No compatible GPU detected. Quick Generate is still available."
            );
        }

        const webllm = await import(
            "https://esm.run/@mlc-ai/web-llm"
        );

        engine = await webllm.CreateMLCEngine(model, {
            initProgressCallback: onProgress
        });

        return model;
    })();

    try {
        return await loadingPromise;
    } catch (error) {
        engine = null;
        throw error;
    } finally {
        loadingPromise = null;
    }
}

export async function enhance(
    draft,
    onUpdate = () => {}
) {
    if (!draft || !draft.trim()) {
        throw new Error("Generate a draft first.");
    }

    if (generating) {
        throw new Error(
            "An AI enhancement is already running."
        );
    }

    generating = true;

    try {
        await loadAI();

        const chunks = await engine.chat.completions.create({
            messages: [
                {
                    role: "system",
                    content: SYSTEM_PROMPT
                },
                {
                    role: "user",
                    content: `
Rewrite the draft below into an improved AI prompt.

Do not complete the task described in the draft.
Only improve the instructions.

DRAFT:

${draft}

Return the complete improved prompt.
`
                }
            ],

            temperature: 0.2,
            max_tokens: 512,
            stream: true
        });

        let result = "";
        let finishReason = null;

        for await (const chunk of chunks) {
            const choice = chunk.choices?.[0];

            result += choice?.delta?.content || "";

            if (choice?.finish_reason) {
                finishReason = choice.finish_reason;
            }

            onUpdate(result);
        }

        result = result.trim();

        if (!result) {
            throw new Error(
                "AI returned an empty response. Keep the original prompt."
            );
        }

        if (finishReason === "length") {
            throw new Error(
                "AI reached its output limit. The response may be incomplete. Keep the original prompt or retry."
            );
        }

        return result;

    } catch (error) {
        if (/model not loaded|device lost|GPU device/i.test(error.message || "")) {
            const oldEngine = engine;
            engine = null;

            try {
                await oldEngine?.unload();
            } catch {
                // The previous engine may already be unavailable.
            }
        }

        throw error;

    } finally {
        generating = false;
    }
}
