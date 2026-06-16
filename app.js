/**
 * app.js - Main Photobooth Application Logic
 * Integrates WebRTC camera, sequence capturing, editing suite, stickers, and IndexedDB admin.
 */

import { initDB, savePhoto, getAllPhotos, deletePhoto, clearAllPhotos } from './db.js';
import { playCountdownBeep, playShutterClick } from './audio.js';
import { addStickerToWorkspace, deselectAllStickers, addTextStickerToWorkspace } from './stickers.js';

// Application State
let stream = null;
let selectedRatio = '4-cut'; // '4-cut', '1:1', '4-3'
let liveFilter = 'normal';
let editFilter = 'normal';
let capturedPhotos = [];      // Stores the raw HTML5 Canvas snapshots
let layoutStyle = '4x1';       // '4x1', '1x4', '2x2', 'collage'
let layoutSingleStyle = 'classic'; // 'classic', 'polaroid', 'film'
let frameBackground = 'frame-bg-white';
let customFooterText = 'NightBooth';

// Admin auth
const ADMIN_PASSWORD = 'admin';

// DOM Elements
const screenWelcome = document.getElementById('screen-welcome');
const screenCapture = document.getElementById('screen-capture');
const screenEditor = document.getElementById('screen-editor');
const screenAdmin = document.getElementById('screen-admin');

const btnStartBooth = document.getElementById('btn-start-booth');
const btnBackToWelcome = document.getElementById('btn-back-to-welcome');
const btnTriggerCapture = document.getElementById('btn-trigger-capture');
const webcamVideo = document.getElementById('webcam-video');
const selectCamera = document.getElementById('select-camera');
const countdownOverlay = document.getElementById('countdown-overlay');
const countdownText = document.getElementById('countdown-text');
const cameraFlash = document.getElementById('camera-flash');
const stripProgressBar = document.getElementById('strip-progress-bar');
const videoFrameOuter = document.getElementById('video-frame-outer');
const liveFilterOverlay = document.getElementById('live-filter-overlay');

// Editor DOM
const editingPreviewImage = document.getElementById('editing-preview-image');
const stickerCanvasContainer = document.getElementById('sticker-canvas-container');
const btnCancelEdit = document.getElementById('btn-cancel-edit');
const btnSavePrint = document.getElementById('btn-save-print');
const editorFilterOverlay = document.getElementById('editor-filter-overlay');

const sliderBrightness = document.getElementById('slider-brightness');
const sliderContrast = document.getElementById('slider-contrast');
const sliderSaturation = document.getElementById('slider-saturation');
const sliderBlur = document.getElementById('slider-blur');
const sliderVignette = document.getElementById('slider-vignette');
const sliderWarmth = document.getElementById('slider-warmth');

const labelBrightness = document.getElementById('label-brightness');
const labelContrast = document.getElementById('label-contrast');
const labelSaturation = document.getElementById('label-saturation');
const labelBlur = document.getElementById('label-blur');
const labelVignette = document.getElementById('label-vignette');
const labelWarmth = document.getElementById('label-warmth');

const btnLayoutStrip = document.getElementById('btn-layout-strip');
const btnLayoutHoriz = document.getElementById('btn-layout-horiz');
const btnLayoutGrid = document.getElementById('btn-layout-grid');
const btnLayoutCollage = document.getElementById('btn-layout-collage');

const btnLayoutClassic = document.getElementById('btn-layout-classic');
const btnLayoutPolaroid = document.getElementById('btn-layout-polaroid');
const btnLayoutFilm = document.getElementById('btn-layout-film');
const btnShufflePhotos = document.getElementById('btn-shuffle-photos');

const layoutChoices4cut = document.getElementById('layout-choices-4cut');
const layoutChoicesSingle = document.getElementById('layout-choices-single');
const reorderContainerBox = document.getElementById('reorder-container-box');
const rearrangeSection = document.getElementById('rearrange-section');

// Text Sticker Tool DOM Elements
const inputStickerText = document.getElementById('input-sticker-text');
const selectTextFont = document.getElementById('select-text-font');
const inputTextColor = document.getElementById('input-text-color');
const btnAddTextSticker = document.getElementById('btn-add-text-sticker');
const inputFooterText = document.getElementById('input-footer-text');

// Admin DOM
const btnAdminGear = document.getElementById('btn-admin-gear');
const adminAuthModal = document.getElementById('admin-auth-modal');
const adminPasswordInput = document.getElementById('admin-password-input');
const adminAuthError = document.getElementById('admin-auth-error');
const btnAdminAuthCancel = document.getElementById('btn-admin-auth-cancel');
const btnAdminAuthSubmit = document.getElementById('btn-admin-auth-submit');
const btnAdminClose = document.getElementById('btn-admin-close');
const btnAdminDownloadAll = document.getElementById('btn-admin-download-all');
const btnAdminClearDb = document.getElementById('btn-admin-clear-db');
const adminGalleryGrid = document.getElementById('admin-gallery-grid');

const statTotal = document.getElementById('admin-stat-total');
const stat4cut = document.getElementById('admin-stat-4cut');
const stat11 = document.getElementById('admin-stat-11');
const stat43 = document.getElementById('admin-stat-43');

// Initialize the Application
async function init() {
    // Init Lucide Icons
    if (window.lucide) {
        window.lucide.createIcons();
    }

    // Initialize IndexedDB
    try {
        await initDB();
    } catch (err) {
        console.error('Database connection failed', err);
    }

    // Bind Event Listeners
    btnStartBooth.addEventListener('click', startBooth);
    btnBackToWelcome.addEventListener('click', stopBooth);
    btnTriggerCapture.addEventListener('click', startCaptureSequence);
    btnCancelEdit.addEventListener('click', cancelEditing);
    btnSavePrint.addEventListener('click', finalizeAndExport);

    // Camera switches
    selectCamera.addEventListener('change', (e) => {
        if (stream) {
            startCamera(e.target.value);
        }
    });

    // Landing Header navigation
    document.getElementById('btn-header-home').addEventListener('click', () => {
        if (!screenWelcome.classList.contains('hidden')) return;
        if (confirm('Discard changes and return home?')) {
            stopBooth();
            cancelEditing();
            hideAdmin();
        }
    });

    // Live Filters
    document.querySelectorAll('#live-filter-list button').forEach(button => {
        button.addEventListener('click', (e) => {
            document.querySelectorAll('#live-filter-list button').forEach(btn => btn.classList.remove('active', 'border-violet-500', 'bg-violet-50'));
            document.querySelectorAll('#live-filter-list button').forEach(btn => btn.classList.add('border-slate-200', 'bg-white'));
            
            button.classList.add('active', 'border-violet-500', 'bg-violet-50');
            button.classList.remove('border-slate-200', 'bg-white');

            liveFilter = button.dataset.filter;
            applyLiveFilter(liveFilter);
        });
    });

    // Frame backgrounds selector
    document.querySelectorAll('#frame-background-list button').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('#frame-background-list button').forEach(btn => btn.classList.remove('active', 'border-violet-500'));
            document.querySelectorAll('#frame-background-list button').forEach(btn => btn.classList.add('border-slate-200'));

            button.classList.add('active', 'border-violet-500');
            button.classList.remove('border-slate-200');

            frameBackground = button.dataset.bg;
            updateEditorPreview();
        });
    });

    // Slider Adjustments
    sliderBrightness.addEventListener('input', (e) => {
        labelBrightness.textContent = `${e.target.value}%`;
        applyEditorFilters();
    });
    sliderContrast.addEventListener('input', (e) => {
        labelContrast.textContent = `${e.target.value}%`;
        applyEditorFilters();
    });
    sliderSaturation.addEventListener('input', (e) => {
        labelSaturation.textContent = `${e.target.value}%`;
        applyEditorFilters();
    });
    sliderBlur.addEventListener('input', (e) => {
        labelBlur.textContent = `${e.target.value}px`;
        applyEditorFilters();
    });
    sliderVignette.addEventListener('input', (e) => {
        labelVignette.textContent = `${e.target.value}%`;
        applyEditorFilters();
    });
    sliderWarmth.addEventListener('input', (e) => {
        labelWarmth.textContent = `${e.target.value}°`;
        applyEditorFilters();
    });

    // 4-Cut Layout Toggles
    const set4cutLayoutBtnActive = (activeBtn) => {
        [btnLayoutStrip, btnLayoutHoriz, btnLayoutGrid, btnLayoutCollage].forEach(btn => {
            btn.classList.remove('active', 'border-violet-500', 'bg-violet-50');
            btn.classList.add('border-slate-200', 'bg-white');
        });
        activeBtn.classList.add('active', 'border-violet-500', 'bg-violet-50');
        activeBtn.classList.remove('border-slate-200', 'bg-white');
    };

    btnLayoutStrip.addEventListener('click', () => {
        set4cutLayoutBtnActive(btnLayoutStrip);
        layoutStyle = '4x1';
        updateEditorPreview();
    });
    btnLayoutHoriz.addEventListener('click', () => {
        set4cutLayoutBtnActive(btnLayoutHoriz);
        layoutStyle = '1x4';
        updateEditorPreview();
    });
    btnLayoutGrid.addEventListener('click', () => {
        set4cutLayoutBtnActive(btnLayoutGrid);
        layoutStyle = '2x2';
        updateEditorPreview();
    });
    btnLayoutCollage.addEventListener('click', () => {
        set4cutLayoutBtnActive(btnLayoutCollage);
        layoutStyle = 'collage';
        updateEditorPreview();
    });

    // Single Photo Layout Toggles
    const setSingleLayoutBtnActive = (activeBtn) => {
        [btnLayoutClassic, btnLayoutPolaroid, btnLayoutFilm].forEach(btn => {
            btn.classList.remove('active', 'border-violet-500', 'bg-violet-50');
            btn.classList.add('border-slate-200', 'bg-white');
        });
        activeBtn.classList.add('active', 'border-violet-500', 'bg-violet-50');
        activeBtn.classList.remove('border-slate-200', 'bg-white');
    };

    btnLayoutClassic.addEventListener('click', () => {
        setSingleLayoutBtnActive(btnLayoutClassic);
        layoutSingleStyle = 'classic';
        updateEditorPreview();
    });
    btnLayoutPolaroid.addEventListener('click', () => {
        setSingleLayoutBtnActive(btnLayoutPolaroid);
        layoutSingleStyle = 'polaroid';
        updateEditorPreview();
    });
    btnLayoutFilm.addEventListener('click', () => {
        setSingleLayoutBtnActive(btnLayoutFilm);
        layoutSingleStyle = 'film';
        updateEditorPreview();
    });

    btnShufflePhotos.addEventListener('click', () => {
        // Shuffle the array of captured pictures
        if (capturedPhotos.length > 1) {
            capturedPhotos = capturedPhotos.sort(() => Math.random() - 0.5);
            updateEditorPreview();
        }
    });

    // Text Sticker tool adding handler
    btnAddTextSticker.addEventListener('click', () => {
        const text = inputStickerText.value.trim();
        const font = selectTextFont.value;
        const color = inputTextColor.value;
        if (text) {
            addTextStickerToWorkspace(text, font, color, stickerCanvasContainer);
            inputStickerText.value = '';
        }
    });

    // Sticker selection clicking
    document.querySelectorAll('.emoji-btn').forEach(button => {
        button.addEventListener('click', () => {
            const emoji = button.textContent;
            addStickerToWorkspace(emoji, stickerCanvasContainer);
        });
    });

    // Deselect sticker when clicking on the workspace background
    stickerCanvasContainer.addEventListener('pointerdown', (e) => {
        if (e.target === stickerCanvasContainer || e.target === editingPreviewImage) {
            deselectAllStickers();
        }
    });

    // Custom Footer/Branding Text
    inputFooterText.addEventListener('input', (e) => {
        customFooterText = e.target.value;
        updateEditorPreview();
    });

    // Admin Authentications
    btnAdminGear.addEventListener('click', () => {
        adminAuthModal.classList.remove('hidden');
        adminPasswordInput.value = '';
        adminPasswordInput.focus();
        adminAuthError.classList.add('hidden');
    });
    btnAdminAuthCancel.addEventListener('click', () => adminAuthModal.classList.add('hidden'));
    btnAdminAuthSubmit.addEventListener('click', submitAdminAuth);
    adminPasswordInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitAdminAuth();
    });

    btnAdminClose.addEventListener('click', hideAdmin);
    btnAdminDownloadAll.addEventListener('click', downloadAllPhotosZIP);
    btnAdminClearDb.addEventListener('click', clearGalleryDatabase);

    // Make sure preview container adjusts size properly
    const syncContainerSize = () => {
        stickerCanvasContainer.style.width = '';
        stickerCanvasContainer.style.height = '';
        
        // Force browser layout calculation to obtain exact dimensions
        const width = editingPreviewImage.clientWidth;
        const height = editingPreviewImage.clientHeight;
        
        stickerCanvasContainer.style.width = `${width}px`;
        stickerCanvasContainer.style.height = `${height}px`;
    };

    editingPreviewImage.onload = syncContainerSize;
    window.addEventListener('resize', syncContainerSize);
}

// ---------------- LIVE CAPTURE OPERATIONS ----------------

async function startBooth() {
    // Read ratio option selected
    const selectedRadio = document.querySelector('input[name="ratio-option"]:checked');
    selectedRatio = selectedRadio ? selectedRadio.value : '4-cut';

    // Update screen views
    screenWelcome.classList.add('hidden');
    screenCapture.classList.remove('hidden');

    // Resize outer container aspect ratio styling
    videoFrameOuter.className = 'relative w-full flex justify-center items-center bg-slate-900 rounded-2xl overflow-hidden shadow-inner border border-slate-800 ';
    if (selectedRatio === '4-cut') {
        videoFrameOuter.classList.add('ratio-4-cut');
    } else if (selectedRatio === '1:1') {
        videoFrameOuter.classList.add('ratio-1-1');
    } else {
        videoFrameOuter.classList.add('ratio-4-3');
    }

    // Set Live filter overlay class
    applyLiveFilter(liveFilter);

    // Start camera stream
    await startCamera();
    await populateCameraList();
}

async function stopBooth() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }
    webcamVideo.srcObject = null;
    screenCapture.classList.add('hidden');
    screenWelcome.classList.remove('hidden');
}

async function startCamera(deviceId = null) {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }

    const constraints = {
        video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user'
        },
        audio: false
    };

    if (deviceId) {
        constraints.video.deviceId = { exact: deviceId };
    }

    try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        webcamVideo.srcObject = stream;
    } catch (err) {
        console.error('Camera streaming failed:', err);
        alert('Could not start webcam. Please grant camera permissions in your browser settings.');
        stopBooth();
    }
}

async function populateCameraList() {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');
        
        selectCamera.innerHTML = '';
        
        if (videoDevices.length === 0) {
            selectCamera.innerHTML = '<option value="">No cameras found</option>';
            return;
        }

        videoDevices.forEach((device, index) => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            option.textContent = device.label || `Camera ${index + 1}`;
            selectCamera.appendChild(option);
        });
    } catch (err) {
        console.warn('Could not enumerate cameras:', err);
    }
}

function applyLiveFilter(filterName) {
    // Remove all previous overlays
    liveFilterOverlay.className = 'absolute inset-0 pointer-events-none';
    webcamVideo.style.filter = '';

    if (filterName === 'bw') {
        webcamVideo.style.filter = 'grayscale(100%)';
    } else if (filterName === 'sepia') {
        webcamVideo.style.filter = 'sepia(100%)';
    } else if (filterName === 'retro') {
        webcamVideo.style.filter = 'sepia(30%) saturate(120%) contrast(90%) hue-rotate(-10deg)';
        liveFilterOverlay.classList.add('retro-overlay');
    } else if (filterName === 'cyberpunk') {
        webcamVideo.style.filter = 'saturate(160%) contrast(115%) hue-rotate(180deg)';
        liveFilterOverlay.classList.add('cyberpunk-overlay');
    } else if (filterName === 'grain') {
        liveFilterOverlay.classList.add('grainy-overlay');
    } else if (filterName === 'sunset') {
        webcamVideo.style.filter = 'sepia(15%) saturate(140%) contrast(100%) hue-rotate(-5deg) brightness(105%)';
    } else if (filterName === 'cool') {
        webcamVideo.style.filter = 'saturate(80%) hue-rotate(15deg) contrast(95%) brightness(95%)';
    } else if (filterName === 'vaporwave') {
        webcamVideo.style.filter = 'saturate(180%) hue-rotate(-20deg) contrast(110%) brightness(110%)';
    } else if (filterName === 'manga') {
        webcamVideo.style.filter = 'grayscale(100%) contrast(300%) brightness(80%)';
    }
}

// ---------------- CAPTURE SEQUENCE ENGINE ----------------

async function startCaptureSequence() {
    btnTriggerCapture.disabled = true;
    btnTriggerCapture.classList.add('opacity-50', 'cursor-not-allowed');

    capturedPhotos = [];
    editFilter = liveFilter; // Transfer filter state to editor

    const totalCaptures = selectedRatio === '4-cut' ? 4 : 1;

    if (selectedRatio === '4-cut') {
        stripProgressBar.style.display = 'flex';
        resetProgressDots();
    }

    for (let i = 0; i < totalCaptures; i++) {
        if (selectedRatio === '4-cut') {
            updateProgressDot(i, 'active');
        }

        // Show countdown overlay
        countdownOverlay.classList.remove('hidden');
        
        // Loop 3, 2, 1
        for (let countdown = 3; countdown > 0; countdown--) {
            countdownText.textContent = countdown;
            countdownText.classList.remove('countdown-number');
            // Trigger reflow to restart animation
            void countdownText.offsetWidth; 
            countdownText.classList.add('countdown-number');
            
            playCountdownBeep(880, 0.12);
            await delay(1000);
        }

        // Countdown hits 0
        countdownOverlay.classList.add('hidden');

        // Play high pitch final capture beep
        playCountdownBeep(1320, 0.2);

        // Flash screen
        cameraFlash.classList.add('flash-active');
        playShutterClick();
        
        // Capture frame
        captureFrame();
        
        if (selectedRatio === '4-cut') {
            updateProgressDot(i, 'done');
        }

        // Clear flash overlay
        await delay(150);
        cameraFlash.classList.remove('flash-active');

        // Delay between shots in sequence
        if (i < totalCaptures - 1) {
            await delay(1800); // 1.8 seconds transition to prepare pose
        }
    }

    // Capture complete. Move to Editor Screen.
    await delay(500);
    stripProgressBar.style.display = 'none';
    btnTriggerCapture.disabled = false;
    btnTriggerCapture.classList.remove('opacity-50', 'cursor-not-allowed');

    // Turn off camera stream
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }

    // Switch to editing view
    screenCapture.classList.add('hidden');
    screenEditor.classList.remove('hidden');

    // Set layout options availability
    rearrangeSection.classList.remove('hidden');
    if (selectedRatio === '4-cut') {
        layoutChoices4cut.classList.remove('hidden');
        layoutChoicesSingle.classList.add('hidden');
        reorderContainerBox.classList.remove('hidden');
    } else {
        layoutChoices4cut.classList.add('hidden');
        layoutChoicesSingle.classList.remove('hidden');
        reorderContainerBox.classList.add('hidden');
    }

    // Set Slider values back to default
    sliderBrightness.value = 100;
    sliderContrast.value = 100;
    sliderSaturation.value = 100;
    sliderBlur.value = 0;
    sliderVignette.value = 0;
    sliderWarmth.value = 0;

    labelBrightness.textContent = '100%';
    labelContrast.textContent = '100%';
    labelSaturation.textContent = '100%';
    labelBlur.textContent = '0px';
    labelVignette.textContent = '0%';
    labelWarmth.textContent = '0°';

    // Clear previous stickers and texts
    inputStickerText.value = '';
    customFooterText = 'NightBooth';
    inputFooterText.value = 'NightBooth';
    const stickers = stickerCanvasContainer.querySelectorAll('.sticker-wrapper');
    stickers.forEach(s => s.remove());

    updateEditorPreview();
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function resetProgressDots() {
    for (let idx = 1; idx <= 4; idx++) {
        const dot = document.getElementById(`strip-progress-dot-${idx}`);
        dot.className = 'w-5 h-5 rounded-full border-2 border-white/50 bg-transparent flex items-center justify-center font-bold text-[10px] text-white';
        dot.textContent = idx;
    }
}

function updateProgressDot(index, status) {
    const dot = document.getElementById(`strip-progress-dot-${index + 1}`);
    if (status === 'active') {
        dot.className = 'w-5 h-5 rounded-full border-2 border-amber-400 bg-amber-400/30 flex items-center justify-center font-bold text-[10px] text-amber-400 animate-pulse';
    } else if (status === 'done') {
        dot.className = 'w-5 h-5 rounded-full border-2 border-emerald-500 bg-emerald-500 flex items-center justify-center font-bold text-[10px] text-white';
        dot.innerHTML = '✓';
    }
}

function captureFrame() {
    // Generate snapshot canvas from stream
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = webcamVideo.videoWidth || 640;
    tempCanvas.height = webcamVideo.videoHeight || 480;
    const ctx = tempCanvas.getContext('2d');

    // Mirror image for realistic user view
    ctx.translate(tempCanvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(webcamVideo, 0, 0, tempCanvas.width, tempCanvas.height);

    // Crop based on aspect ratio
    const croppedCanvas = document.createElement('canvas');
    const cCtx = croppedCanvas.getContext('2d');

    const vw = tempCanvas.width;
    const vh = tempCanvas.height;

    if (selectedRatio === '4:3') {
        // Crop standard 3:4 portrait
        const cropHeight = vh;
        const cropWidth = vh * (3 / 4);
        const startX = (vw - cropWidth) / 2;

        croppedCanvas.width = 600;
        croppedCanvas.height = 800;
        cCtx.drawImage(tempCanvas, startX, 0, cropWidth, cropHeight, 0, 0, 600, 800);
    } else if (selectedRatio === '1:1') {
        // Crop square 1:1
        const cropWidth = vh;
        const cropHeight = vh;
        const startX = (vw - cropWidth) / 2;

        croppedCanvas.width = 800;
        croppedCanvas.height = 800;
        cCtx.drawImage(tempCanvas, startX, 0, cropWidth, cropHeight, 0, 0, 800, 800);
    } else {
        // Crop 4-Cut. We crop landscape 4:3 blocks for strip, which works perfectly.
        const cropHeight = vh;
        const cropWidth = vh * (4 / 3);
        const startX = (vw - cropWidth) / 2;

        croppedCanvas.width = 640;
        croppedCanvas.height = 480;
        cCtx.drawImage(tempCanvas, startX, 0, cropWidth, cropHeight, 0, 0, 640, 480);
    }

    capturedPhotos.push(croppedCanvas);
}

// ---------------- EDITOR SUITE OPERATIONS ----------------

function cancelEditing() {
    screenEditor.classList.add('hidden');
    startBooth();
}

/**
 * Builds the composite image based on current parameters and outputs a dataURL.
 * This is painted as background of the sticker editor.
 */
function updateEditorPreview() {
    // Clear inline styles so the image can resize naturally based on its layout
    stickerCanvasContainer.style.width = '';
    stickerCanvasContainer.style.height = '';

    const compositeCanvas = renderCompositeCanvas(false); // Render without stickers for background
    editingPreviewImage.src = compositeCanvas.toDataURL('image/png');
    applyEditorFilters();
}

function applyEditorFilters() {
    // Apply brightness, contrast, saturation, blur, and warmth filters in CSS preview
    const br = sliderBrightness.value;
    const co = sliderContrast.value;
    const sa = sliderSaturation.value;
    const bl = sliderBlur.value;
    const wa = sliderWarmth.value;

    let filterString = `brightness(${br}%) contrast(${co}%) saturate(${sa}%) blur(${bl}px) hue-rotate(${wa}deg)`;
    if (editFilter === 'bw') {
        filterString += ' grayscale(100%)';
    } else if (editFilter === 'sepia') {
        filterString += ' sepia(100%)';
    } else if (editFilter === 'retro') {
        filterString += ' sepia(30%) saturate(120%) contrast(90%) hue-rotate(-10deg)';
    } else if (editFilter === 'cyberpunk') {
        filterString += ' saturate(160%) contrast(115%) hue-rotate(180deg)';
    } else if (editFilter === 'sunset') {
        filterString += ' sepia(15%) saturate(140%) contrast(100%) hue-rotate(-5deg) brightness(105%)';
    } else if (editFilter === 'cool') {
        filterString += ' saturate(80%) hue-rotate(15deg) contrast(95%) brightness(95%)';
    } else if (editFilter === 'vaporwave') {
        filterString += ' saturate(180%) hue-rotate(-20deg) contrast(110%) brightness(110%)';
    } else if (editFilter === 'manga') {
        filterString += ' grayscale(100%) contrast(300%) brightness(80%)';
    }

    editingPreviewImage.style.filter = filterString;

    // Handle Vignette and other overlays in editorFilterOverlay
    editorFilterOverlay.className = 'absolute inset-0 pointer-events-none rounded-sm';
    editorFilterOverlay.style.background = '';
    editorFilterOverlay.style.mixBlendMode = '';

    const vig = sliderVignette.value;
    if (vig > 0) {
        editorFilterOverlay.style.background = `radial-gradient(circle, rgba(0,0,0,0) ${100 - vig}%, rgba(0,0,0,${vig / 100 * 0.85}) 100%)`;
    }

    // Layer additional filters overlay
    if (editFilter === 'grain') {
        editorFilterOverlay.classList.add('grainy-overlay');
    } else if (editFilter === 'retro') {
        editorFilterOverlay.classList.add('retro-overlay');
    } else if (editFilter === 'cyberpunk') {
        editorFilterOverlay.classList.add('cyberpunk-overlay');
    }
}

/**
 * Composites the photos, background frame, styles, and branding into a Canvas object.
 * @param {boolean} includeStickers - Whether to draw stickers onto the canvas (final compile).
 * @returns {HTMLCanvasElement}
 */
function renderCompositeCanvas(includeStickers = false) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // Layout configuration values
    let pw = 0, ph = 0; // photo width/height
    let canvasW = 0, canvasH = 0;

    if (selectedRatio === '4:3') {
        pw = 900;
        ph = 1200;
        if (layoutSingleStyle === 'classic') {
            canvasW = pw + 120; // 60px borders
            canvasH = ph + 220; // 60px top, 160px bottom
        } else if (layoutSingleStyle === 'polaroid') {
            canvasW = pw + 100; // 50px borders
            canvasH = ph + 340; // 50px top, 290px bottom
        } else {
            // filmstrip
            canvasW = pw + 220; // 110px borders for film sprockets
            canvasH = ph + 220; // 60px top, 160px bottom
        }
    } else if (selectedRatio === '1:1') {
        pw = 1000;
        ph = 1000;
        if (layoutSingleStyle === 'classic') {
            canvasW = pw + 120; // 60px borders
            canvasH = ph + 220; // 60px top, 160px bottom
        } else if (layoutSingleStyle === 'polaroid') {
            canvasW = pw + 100;
            canvasH = ph + 340;
        } else {
            // filmstrip
            canvasW = pw + 220;
            canvasH = ph + 220;
        }
    } else {
        // 4-Cut Strip
        if (layoutStyle === '4x1') {
            pw = 640;
            ph = 480;
            canvasW = pw + 100; // 50px side borders
            canvasH = (ph * 4) + (30 * 3) + 100 + 160; // 4 photos + 3 gaps (30px) + 50px top + 160px bottom
        } else if (layoutStyle === '1x4') {
            pw = 640;
            ph = 480;
            canvasW = (pw * 4) + (30 * 3) + 100; // 4 photos + 3 gaps (30px) + 50px side borders
            canvasH = ph + 240; // 50px top, 190px bottom
        } else if (layoutStyle === '2x2') {
            pw = 640;
            ph = 480;
            canvasW = (pw * 2) + 120; // 2 photos + 40px gap + 40px borders
            canvasH = (ph * 2) + 200; // 2 photos + 40px gap + 40px top + 120px bottom
        } else {
            // collage
            canvasW = 1200;
            canvasH = 1280;
        }
    }

    canvas.width = canvasW;
    canvas.height = canvasH;

    // 1. Draw Background Frame
    drawCanvasBackground(ctx, canvasW, canvasH, frameBackground);

    // Film Strip Background Sprockets
    if ((selectedRatio === '1:1' || selectedRatio === '4:3') && layoutSingleStyle === 'film') {
        drawFilmSprockets(ctx, canvasW, canvasH);
    }

    // 2. Setup image adjustments for photos
    ctx.save();
    
    // Applying adjustments to Canvas Context
    const br = sliderBrightness.value;
    const co = sliderContrast.value;
    const sa = sliderSaturation.value;
    const bl = sliderBlur.value;
    const wa = sliderWarmth.value;
    
    let filterStr = `brightness(${br}%) contrast(${co}%) saturate(${sa}%) blur(${bl}px) hue-rotate(${wa}deg)`;
    if (editFilter === 'bw') {
        filterStr += ' grayscale(100%)';
    } else if (editFilter === 'sepia') {
        filterStr += ' sepia(100%)';
    } else if (editFilter === 'retro') {
        filterStr += ' sepia(30%) saturate(120%) contrast(90%) hue-rotate(-10deg)';
    } else if (editFilter === 'cyberpunk') {
        filterStr += ' saturate(160%) contrast(115%) hue-rotate(180deg)';
    } else if (editFilter === 'sunset') {
        filterStr += ' sepia(15%) saturate(140%) contrast(100%) hue-rotate(-5deg) brightness(105%)';
    } else if (editFilter === 'cool') {
        filterStr += ' saturate(80%) hue-rotate(15deg) contrast(95%) brightness(95%)';
    } else if (editFilter === 'vaporwave') {
        filterStr += ' saturate(180%) hue-rotate(-20deg) contrast(110%) brightness(110%)';
    } else if (editFilter === 'manga') {
        filterStr += ' grayscale(100%) contrast(300%) brightness(80%)';
    }
    
    ctx.filter = filterStr;

    // 3. Draw Captured Photos
    if (selectedRatio === '4:3') {
        const photo = capturedPhotos[0];
        if (photo) {
            if (layoutSingleStyle === 'classic') {
                ctx.drawImage(photo, 60, 60, pw, ph);
            } else if (layoutSingleStyle === 'polaroid') {
                ctx.drawImage(photo, 50, 50, pw, ph);
            } else {
                // film
                ctx.drawImage(photo, 110, 60, pw, ph);
            }
        }
    } else if (selectedRatio === '1:1') {
        const photo = capturedPhotos[0];
        if (photo) {
            if (layoutSingleStyle === 'classic') {
                ctx.drawImage(photo, 60, 60, pw, ph);
            } else if (layoutSingleStyle === 'polaroid') {
                ctx.drawImage(photo, 50, 50, pw, ph);
            } else {
                // film
                ctx.drawImage(photo, 110, 60, pw, ph);
            }
        }
    } else {
        // 4-Cut
        if (layoutStyle === '4x1') {
            for (let idx = 0; idx < 4; idx++) {
                const photo = capturedPhotos[idx];
                if (photo) {
                    const y = 50 + idx * (ph + 30);
                    ctx.drawImage(photo, 50, y, pw, ph);
                }
            }
        } else if (layoutStyle === '1x4') {
            for (let idx = 0; idx < 4; idx++) {
                const photo = capturedPhotos[idx];
                if (photo) {
                    const x = 50 + idx * (pw + 30);
                    ctx.drawImage(photo, x, 50, pw, ph);
                }
            }
        } else if (layoutStyle === '2x2') {
            const positions = [
                { x: 40, y: 40 },
                { x: 40 + pw + 40, y: 40 },
                { x: 40, y: 40 + ph + 40 },
                { x: 40 + pw + 40, y: 40 + ph + 40 }
            ];
            for (let idx = 0; idx < 4; idx++) {
                const photo = capturedPhotos[idx];
                if (photo) {
                    ctx.drawImage(photo, positions[idx].x, positions[idx].y, pw, ph);
                }
            }
        } else {
            // Collage scrapbook layout
            const collageData = [
                { x: 320, y: 320, rot: -0.06, w: 460, h: 345 },
                { x: 860, y: 280, rot: 0.05, w: 460, h: 345 },
                { x: 300, y: 840, rot: 0.04, w: 460, h: 345 },
                { x: 840, y: 800, rot: -0.03, w: 460, h: 345 }
            ];
            for (let idx = 0; idx < 4; idx++) {
                const photo = capturedPhotos[idx];
                if (photo) {
                    ctx.save();
                    ctx.translate(collageData[idx].x, collageData[idx].y);
                    ctx.rotate(collageData[idx].rot);
                    
                    // White backing frame shadow
                    ctx.fillStyle = '#ffffff';
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
                    ctx.shadowBlur = 12;
                    ctx.shadowOffsetX = 3;
                    ctx.shadowOffsetY = 6;
                    ctx.fillRect(-collageData[idx].w / 2 - 15, -collageData[idx].h / 2 - 15, collageData[idx].w + 30, collageData[idx].h + 60);
                    
                    ctx.shadowColor = 'transparent';
                    ctx.drawImage(photo, -collageData[idx].w / 2, -collageData[idx].h / 2, collageData[idx].w, collageData[idx].h);
                    
                    ctx.fillStyle = '#64748b';
                    ctx.font = '14px Outfit, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(`CUT-0${idx + 1}`, 0, collageData[idx].h / 2 + 30);
                    
                    ctx.restore();
                }
            }
        }
    }
    ctx.restore();

    // Draw Washi Tapes on Love Stripes theme
    if (frameBackground === 'frame-bg-love-stripes') {
        if (selectedRatio === '4:3' || selectedRatio === '1:1') {
            if (layoutSingleStyle === 'classic') {
                drawWashiTape(ctx, 60, 60, -30);
            } else if (layoutSingleStyle === 'polaroid') {
                drawWashiTape(ctx, 50, 50, -30);
            } else {
                // film
                drawWashiTape(ctx, 110, 60, -30);
            }
        } else {
            // 4-Cut
            if (layoutStyle === '4x1') {
                for (let idx = 0; idx < 4; idx++) {
                    const y = 50 + idx * (ph + 30);
                    drawWashiTape(ctx, 50, y, -30);
                }
            } else if (layoutStyle === '1x4') {
                for (let idx = 0; idx < 4; idx++) {
                    const x = 50 + idx * (pw + 30);
                    drawWashiTape(ctx, x, 50, -30);
                }
            } else if (layoutStyle === '2x2') {
                const positions = [
                    { x: 40, y: 40 },
                    { x: 40 + pw + 40, y: 40 },
                    { x: 40, y: 40 + ph + 40 },
                    { x: 40 + pw + 40, y: 40 + ph + 40 }
                ];
                for (let idx = 0; idx < 4; idx++) {
                    drawWashiTape(ctx, positions[idx].x, positions[idx].y, -30);
                }
            } else {
                // Collage
                const collageData = [
                    { x: 320, y: 320, rot: -0.06, w: 460, h: 345 },
                    { x: 860, y: 280, rot: 0.05, w: 460, h: 345 },
                    { x: 300, y: 840, rot: 0.04, w: 460, h: 345 },
                    { x: 840, y: 800, rot: -0.03, w: 460, h: 345 }
                ];
                for (let idx = 0; idx < 4; idx++) {
                    ctx.save();
                    ctx.translate(collageData[idx].x, collageData[idx].y);
                    ctx.rotate(collageData[idx].rot);
                    drawWashiTape(ctx, -collageData[idx].w / 2, -collageData[idx].h / 2, -30);
                    ctx.restore();
                }
            }
        }
    }

    // Draw Theme-Specific Decorative Overlays on top of the photos
    if (frameBackground === 'frame-bg-love-red') {
        // 1. Striped heart at top-left corner
        drawStripedHeart(ctx, 80, 80, 80, '#f43f5e', '#ffffff');

        // 2. Bubble text XOXO at top-right
        drawBubbleText(ctx, 'XOXO', canvasW - 110, 85, 34);

        // 3. Progress bar hearts at top-center (inset slightly if single photo)
        const barY = (selectedRatio === '4-cut') ? 10 : 15;
        drawHeartProgressBar(ctx, canvasW / 2 - 100, barY, 200, 42);

        // 4. Draw additional floating small hearts
        ctx.fillStyle = '#fecdd3';
        drawCanvasHeart(ctx, 45, canvasH - 320, 18);
        drawCanvasHeart(ctx, canvasW - 55, canvasH - 350, 15);
    } else if (frameBackground === 'frame-bg-sakura') {
        // 1. Red Lantern at top-right
        drawLantern(ctx, canvasW - 110, 0, 75);

        // 2. Blossom flowers on the borders / overlapping photos
        drawSakuraFlower(ctx, 60, 60, 24);
        drawSakuraFlower(ctx, 155, 45, 18);
        drawSakuraFlower(ctx, 45, canvasH - 250, 20);
        drawSakuraFlower(ctx, canvasW - 55, canvasH - 290, 22);

        // 3. Gold sparkles
        drawSparkle(ctx, 110, 95, 12);
        drawSparkle(ctx, canvasW - 180, 65, 8);
        drawSparkle(ctx, 80, canvasH - 160, 14);
        drawSparkle(ctx, canvasW - 90, canvasH - 190, 10);
    }

    // 4. Draw blend filters overlays on canvas (Cyberpunk, Retro, Grain)
    if (editFilter === 'cyberpunk') {
        const gradient = ctx.createLinearGradient(0, 0, canvasW, canvasH);
        gradient.addColorStop(0, 'rgba(255, 0, 128, 0.12)');
        gradient.addColorStop(1, 'rgba(0, 255, 255, 0.12)');
        ctx.fillStyle = gradient;
        ctx.globalCompositeOperation = 'color-burn';
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.globalCompositeOperation = 'source-over';
    } else if (editFilter === 'retro') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.05)';
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.globalCompositeOperation = 'source-over';
    } else if (editFilter === 'grain') {
        drawCanvasGrain(ctx, canvasW, canvasH, 0.08);
    }

    // 4.5 Draw Vignette Overlay if active
    const vig = sliderVignette.value;
    if (vig > 0) {
        ctx.save();
        const gradient = ctx.createRadialGradient(
            canvasW / 2, canvasH / 2, Math.min(canvasW, canvasH) * 0.35,
            canvasW / 2, canvasH / 2, Math.max(canvasW, canvasH) * 0.75
        );
        gradient.addColorStop(0, 'rgba(0,0,0,0)');
        gradient.addColorStop(1, `rgba(0, 0, 0, ${vig / 100 * 0.85})`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.restore();
    }

    // 5. Draw branding and logo at the bottom
    const isDarkFrame = frameBackground === 'frame-bg-black';
    ctx.fillStyle = isDarkFrame ? '#ffffff' : '#64748b'; // slate-500 or white
    
    // Position branding depending on the layout style
    let textYLogo = canvasH - 95;
    let textYDate = canvasH - 45;

    if (layoutStyle === '1x4' && selectedRatio === '4-cut') {
        textYLogo = canvasH - 110;
        textYDate = canvasH - 50;
    } else if ((selectedRatio === '1:1' || selectedRatio === '4:3') && layoutSingleStyle === 'polaroid') {
        textYLogo = canvasH - 160;
        textYDate = canvasH - 90;
    }

    const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

    if (frameBackground === 'frame-bg-love-red') {
        // Chunky 3D block LOVE text
        draw3DText(ctx, 'LOVE', canvasW / 2, textYLogo, 56, '#ffe4e6', '#e11d48');

        if (customFooterText) {
            ctx.fillStyle = '#fda4af';
            ctx.font = 'bold 18px Fredoka, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`✨ ${customFooterText.toUpperCase()} ✨`, canvasW / 2, textYDate);
        }
    } else if (frameBackground === 'frame-bg-sakura') {
        // Red / Yellow 3D Text
        draw3DText(ctx, 'HAPPY 2026', canvasW / 2, textYLogo, 46, '#fef08a', '#9f1239');

        if (customFooterText) {
            ctx.fillStyle = '#ffe4e6';
            ctx.font = 'bold 20px Outfit, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`🌸 ${customFooterText} 🌸`, canvasW / 2, textYDate);
        }
    } else if (frameBackground === 'frame-bg-love-stripes') {
        // White capsule memories banner
        ctx.save();

        const bannerW = Math.min(canvasW * 0.76, 500);
        const bannerH = 75;
        const bannerX = canvasW / 2 - bannerW / 2;
        const bannerY = textYLogo - bannerH / 2;

        ctx.shadowColor = 'rgba(225, 29, 72, 0.1)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 4;

        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, bannerX, bannerY, bannerW, bannerH, 22);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#e11d48';
        ctx.font = 'bold italic 22px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const bannerLabel = customFooterText ? `💖 ${customFooterText} 💖` : '💖 Love Memories 💖';
        ctx.fillText(bannerLabel, canvasW / 2, bannerY + bannerH / 2);

        ctx.restore();

        ctx.fillStyle = '#e11d48';
        ctx.font = 'bold 16px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(dateStr, canvasW / 2, bannerY + bannerH + 22);
    } else {
        // Default branding
        ctx.font = 'bold 36px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (customFooterText) {
            ctx.fillText(`✨ ${customFooterText} ✨`, canvasW / 2, textYLogo);
        }

        ctx.font = '500 22px Outfit, sans-serif';
        ctx.fillText(dateStr, canvasW / 2, textYDate);
    }

    // 6. Draw Stickers (if finalized export)
    if (includeStickers) {
        drawStickersOnCanvas(ctx, canvasW, canvasH);
    }

    return canvas;
}

function drawFilmSprockets(ctx, canvasW, canvasH) {
    ctx.fillStyle = '#111827'; // Dark charcoal film sprockets border
    ctx.fillRect(0, 0, 90, canvasH);
    ctx.fillRect(canvasW - 90, 0, 90, canvasH);
    
    // Draw white holes
    ctx.fillStyle = '#f8fafc';
    const holeW = 16, holeH = 26;
    const gap = 35;
    for (let y = 20; y < canvasH - holeH; y += holeH + gap) {
        ctx.fillRect(37, y, holeW, holeH);
        ctx.fillRect(canvasW - 53, y, holeW, holeH);
    }
}

function drawCanvasBackground(ctx, width, height, bgClass) {
    ctx.fillStyle = '#ffffff';

    if (bgClass === 'frame-bg-white') {
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-pink') {
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#fbcfe8');
        gradient.addColorStop(1, '#fdf2f8');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-purple') {
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#e9d5ff');
        gradient.addColorStop(1, '#faf5ff');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-blue') {
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#bae6fd');
        gradient.addColorStop(1, '#f0f9ff');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-yellow') {
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#fef08a');
        gradient.addColorStop(1, '#fefce8');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-black') {
        ctx.fillStyle = '#1e293b'; // Slate 800
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-grid') {
        ctx.fillStyle = '#f8fafc'; // Slate 50
        ctx.fillRect(0, 0, width, height);
        
        ctx.strokeStyle = '#cbd5e1'; // Slate 300
        ctx.lineWidth = 1;
        
        // Draw grid lines
        const step = 40;
        for (let x = step; x < width; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
            ctx.stroke();
        }
        for (let y = step; y < height; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
            ctx.stroke();
        }
    } else if (bgClass === 'frame-bg-hearts') {
        ctx.fillStyle = '#fff1f2'; // Rose 50
        ctx.fillRect(0, 0, width, height);
        
        ctx.fillStyle = '#fecdd3'; // Rose 200
        const heartSize = 25;
        
        // Draw grid pattern of hearts
        for (let x = 30; x < width; x += 60) {
            for (let y = 30; y < height; y += 60) {
                drawCanvasHeart(ctx, x, y, heartSize);
            }
        }
    } else if (bgClass === 'frame-bg-love-red') {
        // Deep Crimson background
        ctx.fillStyle = '#9f1239';
        ctx.fillRect(0, 0, width, height);

        // Inset dashed outline
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 3;
        ctx.setLineDash([15, 10]);
        ctx.strokeRect(18, 18, width - 36, height - 36);
        ctx.setLineDash([]); // Reset
    } else if (bgClass === 'frame-bg-sakura') {
        // Warm coral-rose gradient
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, '#fda4af'); // rose-300
        grad.addColorStop(1, '#f43f5e'); // rose-500
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
    } else if (bgClass === 'frame-bg-love-stripes') {
        // Diagonal Pink & White Stripes
        drawDiagonalStripes(ctx, width, height, '#ffe4e6', '#ffffff');
    }
}

function drawStripedHeart(ctx, x, y, size, color1, color2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, size / 4);
    ctx.quadraticCurveTo(-size / 2, -size / 2, -size / 2, size / 4);
    ctx.quadraticCurveTo(-size / 2, size * 0.75, 0, size);
    ctx.quadraticCurveTo(size / 2, size * 0.75, size / 2, size / 4);
    ctx.quadraticCurveTo(size / 2, -size / 2, 0, size / 4);
    ctx.closePath();
    ctx.clip();
    
    ctx.fillStyle = color1;
    ctx.fillRect(-size, -size, size * 2, size * 2);
    
    ctx.strokeStyle = color2;
    ctx.lineWidth = size / 6;
    for (let offset = -size * 2; offset < size * 2; offset += size / 3) {
        ctx.beginPath();
        ctx.moveTo(offset, -size);
        ctx.lineTo(offset + size * 2, size);
        ctx.stroke();
    }
    ctx.restore();
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function drawHeartProgressBar(ctx, x, y, width, height) {
    ctx.save();
    // Capsule container
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(159, 18, 57, 0.4)'; // Translucent deep red
    drawRoundedRect(ctx, x, y, width, height, height / 2);
    ctx.fill();
    ctx.stroke();
    
    // Draw 4 hearts inside (3 filled pink/white, 1 empty)
    const spacing = width / 5;
    for (let i = 0; i < 4; i++) {
        const hX = x + spacing * (i + 1);
        const hY = y + height / 2 - 9;
        
        ctx.save();
        if (i < 3) {
            ctx.fillStyle = '#fecdd3'; // Rose 200
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            drawCanvasHeart(ctx, hX, hY, 18);
            ctx.fill();
            ctx.stroke();
        } else {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            drawCanvasHeart(ctx, hX, hY, 18);
            ctx.stroke();
        }
        ctx.restore();
    }
    ctx.restore();
}

function drawSakuraFlower(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffe4e6'; // Rose 100 light pink
    ctx.strokeStyle = '#fda4af'; // Rose 300 darker pink border
    ctx.lineWidth = 1.5;
    
    // 5 petals
    for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-size / 2, -size / 2, -size / 2, -size, 0, -size);
        ctx.bezierCurveTo(size / 2, -size, size / 2, -size / 2, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.rotate(Math.PI * 2 / 5);
    }
    
    // Yellow center
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawLantern(ctx, x, y, size) {
    ctx.save();
    // Hanging line
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + size * 0.4);
    ctx.stroke();
    
    // Lantern body (Red oval)
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + size * 1.0, size * 0.45, size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // Gold caps
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(x - size * 0.25, y + size * 0.45, size * 0.5, size * 0.08);
    ctx.fillRect(x - size * 0.25, y + size * 1.45, size * 0.5, size * 0.08);
    
    // Yellow tassel
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + size * 1.53);
    ctx.lineTo(x, y + size * 2.1);
    ctx.stroke();
    
    ctx.restore();
}

function drawBubbleText(ctx, text, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.font = `bold ${size}px Fredoka, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Outer white bubble border
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
    
    // Outer pink shadow
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 6;
    ctx.strokeText(text, 0, 0);
    
    // Inner fill
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 0, 0);
    ctx.restore();
}

function draw3DText(ctx, text, x, y, fontSize, fontColor, shadowColor) {
    ctx.save();
    ctx.font = `bold ${fontSize}px Fredoka, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Shadow layers for 3D
    const depth = 8;
    ctx.fillStyle = shadowColor;
    for (let i = 1; i <= depth; i++) {
        ctx.fillText(text, x + i, y + i);
    }
    
    // White border outline
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    
    // Top fill
    ctx.fillStyle = fontColor;
    ctx.fillText(text, x, y);
    ctx.restore();
}

function drawDiagonalStripes(ctx, width, height, color1, color2) {
    ctx.fillStyle = color1;
    ctx.fillRect(0, 0, width, height);
    
    ctx.fillStyle = color2;
    const stripeW = 35;
    const gap = 35;
    
    for (let offset = -height; offset < width; offset += stripeW + gap) {
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + stripeW, 0);
        ctx.lineTo(offset + stripeW + height, height);
        ctx.lineTo(offset + height, height);
        ctx.closePath();
        ctx.fill();
    }
}

function drawWashiTape(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 180);
    
    // Tape base
    ctx.fillStyle = 'rgba(244, 63, 94, 0.35)'; // Rose-500 semi-transparent washi tape
    ctx.fillRect(-40, -12, 80, 24);
    
    // Tape borders (jagged edge effect)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-40, -12);
    ctx.lineTo(-40, 12);
    ctx.moveTo(40, -12);
    ctx.lineTo(40, 12);
    ctx.stroke();
    
    ctx.restore();
}

function drawSparkle(ctx, x, y, size) {
    ctx.save();
    ctx.fillStyle = '#fef08a'; // Gold Yellow
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(0, 0, size, 0);
    ctx.quadraticCurveTo(0, 0, 0, size);
    ctx.quadraticCurveTo(0, 0, -size, 0);
    ctx.quadraticCurveTo(0, 0, 0, -size);
    ctx.fill();
    ctx.restore();
}

function drawCanvasHeart(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, size / 4);
    ctx.quadraticCurveTo(-size / 2, -size / 2, -size / 2, size / 4);
    ctx.quadraticCurveTo(-size / 2, size * 0.75, 0, size);
    ctx.quadraticCurveTo(size / 2, size * 0.75, size / 2, size / 4);
    ctx.quadraticCurveTo(size / 2, -size / 2, 0, size / 4);
    ctx.fill();
    ctx.restore();
}

function drawCanvasGrain(ctx, width, height, opacity) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
        const noise = (Math.random() - 0.5) * 255 * opacity;
        data[i] = Math.max(0, Math.min(255, data[i] + noise));     // R
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise)); // G
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise)); // B
    }
    ctx.putImageData(imgData, 0, 0);
}

function drawStickersOnCanvas(ctx, canvasW, canvasH) {
    const displayedW = editingPreviewImage.clientWidth;
    const displayedH = editingPreviewImage.clientHeight;

    if (displayedW === 0 || displayedH === 0) return;

    // Get all sticker wrappers
    const wrappers = stickerCanvasContainer.querySelectorAll('.sticker-wrapper');
    const scaleFactorX = canvasW / displayedW;
    const scaleFactorY = canvasH / displayedH;

    wrappers.forEach(wrapper => {
        // Compute translation relative to center
        const centerX = displayedW / 2;
        const centerY = displayedH / 2;

        const stickerPosX = centerX + wrapper.x;
        const stickerPosY = centerY + wrapper.y;

        // Map sticker position to canvas coordinates
        const canvasPosX = stickerPosX * scaleFactorX;
        const canvasPosY = stickerPosY * scaleFactorY;

        ctx.save();
        ctx.translate(canvasPosX, canvasPosY);
        
        // Apply rotation
        ctx.rotate(wrapper.rotation * Math.PI / 180);

        if (wrapper.isText) {
            // Draw typography text sticker
            const fontSize = 32 * wrapper.scale * scaleFactorX;
            ctx.font = `bold ${fontSize}px '${wrapper.fontFamily}', sans-serif`;
            ctx.fillStyle = wrapper.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(wrapper.text, 0, 0);
        } else {
            // Draw standard emoji sticker
            const finalScale = wrapper.scale * scaleFactorX;
            const fontSize = 48 * finalScale;
            ctx.font = `${fontSize}px 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(wrapper.emoji, 0, 0);
        }
        ctx.restore();
    });
}

// ---------------- EXPORT & DB PERSISTENCE ----------------

async function finalizeAndExport() {
    deselectAllStickers(); // Remove outline selectors
    
    btnSavePrint.disabled = true;
    btnSavePrint.innerHTML = '<i data-lucide="loader" class="w-6 h-6 animate-spin"></i> Processing...';
    if (window.lucide) window.lucide.createIcons();

    // Small delay to ensure browser layout syncs
    await delay(100);

    try {
        const finalCanvas = renderCompositeCanvas(true); // Compiles photo + filters + borders + stickers
        const dataURL = finalCanvas.toDataURL('image/png');

        // Save captured photo to IndexedDB
        await savePhoto({
            image: dataURL,
            ratio: selectedRatio,
            timestamp: new Date().toISOString()
        });

        // Trigger individual immediate browser download
        const filename = `nightbooth_${selectedRatio}_${Date.now()}.png`;
        const downloadLink = document.createElement('a');
        downloadLink.href = dataURL;
        downloadLink.download = filename;
        downloadLink.click();

        // Celebration Confetti!
        if (window.confetti) {
            window.confetti({
                particleCount: 150,
                spread: 80,
                origin: { y: 0.6 }
            });
        }

        // Return to welcome screen
        alert('Photo saved and downloaded successfully! 🎉');
        
        // Reset view
        screenEditor.classList.add('hidden');
        screenWelcome.classList.remove('hidden');

    } catch (err) {
        console.error('Failed to export photo:', err);
        alert('An error occurred while compiling your photo.');
    } finally {
        btnSavePrint.disabled = false;
        btnSavePrint.innerHTML = '<i data-lucide="check" class="w-6 h-6"></i> Complete & Save!';
        if (window.lucide) window.lucide.createIcons();
    }
}

// ---------------- ADMIN PANEL OPERATIONS ----------------

function submitAdminAuth() {
    const password = adminPasswordInput.value;
    if (password === ADMIN_PASSWORD) {
        adminAuthModal.classList.add('hidden');
        showAdmin();
    } else {
        adminAuthError.classList.remove('hidden');
        adminPasswordInput.value = '';
        adminPasswordInput.focus();
    }
}

async function showAdmin() {
    screenWelcome.classList.add('hidden');
    screenCapture.classList.add('hidden');
    screenEditor.classList.add('hidden');
    screenAdmin.classList.remove('hidden');

    await loadAdminGallery();
}

function hideAdmin() {
    screenAdmin.classList.add('hidden');
    screenWelcome.classList.remove('hidden');
}

async function loadAdminGallery() {
    try {
        const photos = await getAllPhotos();
        adminGalleryGrid.innerHTML = '';

        // Update Stats
        const total = photos.length;
        const cut4 = photos.filter(p => p.ratio === '4-cut').length;
        const ratio11 = photos.filter(p => p.ratio === '1:1').length;
        const ratio43 = photos.filter(p => p.ratio === '4:3').length;

        statTotal.textContent = total;
        stat4cut.textContent = cut4;
        stat11.textContent = ratio11;
        stat43.textContent = ratio43;

        if (total === 0) {
            adminGalleryGrid.innerHTML = `
                <div class="col-span-full py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
                    <i data-lucide="image-off" class="w-12 h-12 stroke-[1.5]"></i>
                    <span class="text-sm font-semibold">No pictures taken yet!</span>
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        photos.forEach(photo => {
            const date = new Date(photo.timestamp).toLocaleString();
            const card = document.createElement('div');
            card.className = 'bg-white rounded-2xl p-3 border border-slate-200 shadow-sm flex flex-col justify-between gap-3 group relative overflow-hidden';
            
            // Visual badge for Ratio
            let badgeColor = 'bg-rose-100 text-rose-600';
            if (photo.ratio === '1:1') badgeColor = 'bg-purple-100 text-purple-600';
            if (photo.ratio === '4:3') badgeColor = 'bg-sky-100 text-sky-600';

            card.innerHTML = `
                <div class="relative w-full aspect-square bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center border border-slate-100 shadow-inner">
                    <img src="${photo.image}" class="max-w-full max-h-full object-contain pointer-events-none">
                    <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${badgeColor} shadow-sm">${photo.ratio}</span>
                </div>
                <div class="flex flex-col gap-1">
                    <span class="text-[10px] text-slate-400 font-semibold truncate" title="${date}">${date}</span>
                </div>
                <div class="grid grid-cols-2 gap-2 mt-1">
                    <button class="btn-download-item text-xs py-1.5 px-3 bg-violet-50 hover:bg-violet-100 text-violet-600 font-semibold rounded-lg flex items-center justify-center gap-1 transition-all" data-id="${photo.id}">
                        <i data-lucide="download" class="w-3.5 h-3.5"></i> Save
                    </button>
                    <button class="btn-delete-item text-xs py-1.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold rounded-lg flex items-center justify-center gap-1 transition-all" data-id="${photo.id}">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Del
                    </button>
                </div>
            `;

            adminGalleryGrid.appendChild(card);
        });

        // Bind Individual Downloads/Deletes inside gallery cards
        document.querySelectorAll('.btn-download-item').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = btn.dataset.id;
                const match = photos.find(p => p.id == id);
                if (match) {
                    const dl = document.createElement('a');
                    dl.href = match.image;
                    dl.download = `nightbooth_${match.ratio}_${match.id}.png`;
                    dl.click();
                }
            });
        });

        document.querySelectorAll('.btn-delete-item').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = btn.dataset.id;
                if (confirm('Delete this photo permanently from browser storage?')) {
                    await deletePhoto(id);
                    await loadAdminGallery();
                }
            });
        });

        if (window.lucide) window.lucide.createIcons();

    } catch (err) {
        console.error('Failed to load admin gallery:', err);
    }
}

async function downloadAllPhotosZIP() {
    try {
        const photos = await getAllPhotos();
        if (photos.length === 0) {
            alert('No photos available to download.');
            return;
        }

        btnAdminDownloadAll.disabled = true;
        btnAdminDownloadAll.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Zipping...';
        if (window.lucide) window.lucide.createIcons();

        // Initialize JSZip instance
        const zip = new JSZip();

        photos.forEach((photo, index) => {
            // Remove Base64 Data URL prefix
            const base64Data = photo.image.split(',')[1];
            const timestamp = new Date(photo.timestamp).getTime();
            const filename = `nightbooth_${photo.ratio}_id${photo.id}_${timestamp}.png`;
            zip.file(filename, base64Data, { base64: true });
        });

        const zipBlob = await zip.generateAsync({ type: 'blob' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(zipBlob);
        link.download = `nightbooth_all_captures_${Date.now()}.zip`;
        link.click();

        alert('ZIP file download started! Check your downloads folder. 📂');
    } catch (err) {
        console.error('ZIP compilation failed:', err);
        alert('Failed to package zip file.');
    } finally {
        btnAdminDownloadAll.disabled = false;
        btnAdminDownloadAll.innerHTML = '<i data-lucide="download-cloud" class="w-4 h-4"></i> Download All (ZIP)';
        if (window.lucide) window.lucide.createIcons();
    }
}

async function clearGalleryDatabase() {
    if (confirm('CAUTION: Are you sure you want to delete ALL photos? This action CANNOT be undone!')) {
        const secondConfirm = confirm('Double-check: Do you really want to clear the entire local gallery database?');
        if (secondConfirm) {
            try {
                await clearAllPhotos();
                alert('Database cleared successfully.');
                await loadAdminGallery();
            } catch (err) {
                console.error('DB clear failed:', err);
                alert('Failed to clear database.');
            }
        }
    }
}

// Start app
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
