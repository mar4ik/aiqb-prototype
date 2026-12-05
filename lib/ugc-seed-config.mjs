// The creative seed's settings (owner, 5 Dec 2026), read by lib/ugc-diversity.mjs for every /api/ugc request.
// Edit here, not in the code:
//   creative_dimensions: each key is a direction the generator writes for every picture. "unrestricted": invented fresh
//     each time; any other text is used as given (a fixed direction, not checked for repetition). Remove a key to drop it
//   diversity: enabled / avoid_semantic_repetition / regenerate_on_similarity switch the repetition check and the
//     replace step; history_usage, allow_fixed_templates and allow_previous_image_references are honoured as set
//     (exclusion_only, no presets, the image model only ever gets the visitor's photo)
//   constraints: true ones become rules every direction must respect
export const CREATIVE_SEED_CONFIG = {
  "creative_seed_config": {
    "enabled": true,
    "mode": "dynamic",
    "regenerate_on_every_request": true,
    "unique_seed": true,
    "inherit_previous_context": false,
    "creative_dimensions": {
      "scenario": "unrestricted",
      "camera_angle": "unrestricted",
      "perspective": "unrestricted",
      "framing": "unrestricted",
      "pose": "unrestricted",
      "environment": "unrestricted",
      "wardrobe": "unrestricted",
      "materials": "unrestricted",
      "colour_palette": "unrestricted",
      "lighting": "unrestricted",
      "conceptual_absurdity": "unrestricted"
    },
    "diversity": {
      "enabled": true,
      "avoid_semantic_repetition": true,
      "history_usage": "exclusion_only",
      "allow_fixed_templates": false,
      "allow_previous_image_references": false,
      "regenerate_on_similarity": true
    },
    "constraints": {
      "preserve_facial_identity": true,
      "natural_body_proportions": true,
      "minimalist_background": true,
      "extraordinary_fashion": true,
      "physical_absurdity": true,
      "photorealistic": true,
      "no_decorative_clutter": true,
      "no_small_unnecessary_objects": true,
      "no_text": true
    }
  }
}.creative_seed_config;
