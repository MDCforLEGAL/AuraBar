use serde::Deserialize;

#[derive(Deserialize)]
pub struct ChatRequest {
    pub prompt: String,
    pub endpoint: Option<String>,
    pub model: Option<String>,
    pub api_key: Option<String>,
}

/// BYOK chat is deliberately not connected in the foundation. The settings
/// shape and command boundary exist so the UI can be built against them.
pub fn chat(request: ChatRequest) -> Result<String, String> {
    if request.prompt.trim().is_empty() {
        return Err("Type a message for Neo first.".to_string());
    }

    let endpoint = request.endpoint.unwrap_or_default();

    if endpoint.trim().is_empty() {
        return Err("Add a BYOK endpoint and key in settings.".to_string());
    }

    if request.api_key.unwrap_or_default().trim().is_empty() {
        return Err("The BYOK key is missing.".to_string());
    }

    let model = request.model.unwrap_or_else(|| "default".to_string());
    Err(format!(
        "The Linux client is not connected to {model} at {endpoint} yet. This is a foundation build."
    ))
}
