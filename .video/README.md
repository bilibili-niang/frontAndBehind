# ComfyUI video generation

This directory stores the working script and notes for the current AMD Windows ComfyUI video workflow.

## Files

- `run_10s_960x540.py` - working prompt submission script used to generate the test video.
- `run_10s_1080p.py` - higher-resolution variant that was too heavy on this machine.
- `workflow_notes.txt` - short notes on the settings that made the workflow run reliably.

## Current known-good settings

- Input image: `ComfyUI/input/awaken.png`
- Resolution: `960x540`
- Frames: `20`
- Output FPS: `2`
- Audio decode node skipped to reduce load
- Final upscaling can be done separately if needed
