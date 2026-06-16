/**
 * audio.js - Web Audio API Sound Synthesizer
 * Generates countdown beeps and camera shutter click sounds dynamically without external files.
 */

let audioCtx = null;

function getAudioContext() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    // Resume context if suspended (browsers block auto-play until user interaction)
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

/**
 * Plays a quick retro electronic beep for the countdown timer.
 * @param {number} pitch - Pitch frequency in Hz (default: 880Hz)
 * @param {number} duration - Sound duration in seconds (default: 0.1s)
 */
export function playCountdownBeep(pitch = 880, duration = 0.1) {
    try {
        const ctx = getAudioContext();
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch, ctx.currentTime);

        // Exponential decay envelope
        gainNode.gain.setValueAtTime(0.2, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        osc.connect(gainNode);
        gainNode.connect(ctx.destination);

        osc.start();
        osc.stop(ctx.currentTime + duration);
    } catch (err) {
        console.warn('Audio feedback failed:', err);
    }
}

/**
 * Plays a synthetic camera shutter click sound.
 * Combining high-pass white noise with a high-pitched oscillator ring to mimic a camera mechanism.
 */
export function playShutterClick() {
    try {
        const ctx = getAudioContext();
        const now = ctx.currentTime;

        // 1. Create a white noise source for the "shutter" sound
        const bufferSize = ctx.sampleRate * 0.12; // 120ms duration
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = ctx.createBufferSource();
        noiseNode.buffer = buffer;

        // High-pass filter to make noise sound crispy and mechanical
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1000, now);
        // Add resonant peak
        filter.Q.setValueAtTime(3, now);

        // Noise amplitude envelope
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.4, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

        noiseNode.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);

        // 2. Create a metallic oscillator transient for the shutter "click" mechanism
        const clickOsc = ctx.createOscillator();
        clickOsc.type = 'triangle';
        clickOsc.frequency.setValueAtTime(1200, now);
        clickOsc.frequency.exponentialRampToValueAtTime(200, now + 0.04);

        const clickGain = ctx.createGain();
        clickGain.gain.setValueAtTime(0.3, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

        clickOsc.connect(clickGain);
        clickGain.connect(ctx.destination);

        // Start both sources
        noiseNode.start(now);
        clickOsc.start(now);
        
        noiseNode.stop(now + 0.12);
        clickOsc.stop(now + 0.04);
    } catch (err) {
        console.warn('Audio feedback failed:', err);
    }
}
