/**
 * stickers.js - Sticker Interaction Engine
 * Implements mouse and touch drag, resize, and rotation controls for emojis.
 */

let activeSticker = null;

/**
 * Creates an interactive sticker and adds it to the workspace container.
 * @param {string} emoji - The emoji character to use.
 * @param {HTMLElement} container - The workspace container element.
 */
export function addStickerToWorkspace(emoji, container) {
    const wrapper = document.createElement('div');
    wrapper.className = 'sticker-wrapper absolute select-none';
    
    // Default transformation parameters
    wrapper.style.left = '50%';
    wrapper.style.top = '50%';
    wrapper.style.transformOrigin = 'center center';
    
    // State properties stored directly on the element for canvas drawing
    wrapper.emoji = emoji;
    wrapper.x = 0;          // translate X
    wrapper.y = 0;          // translate Y
    wrapper.scale = 1.0;
    wrapper.rotation = 0;   // in degrees

    // Create sticker HTML content
    wrapper.innerHTML = `
        <div class="sticker-content text-5xl cursor-move filter drop-shadow-md select-none transition-transform hover:scale-105 active:scale-95 duration-100">
            ${emoji}
        </div>
        <button class="sticker-btn delete-btn absolute -top-3 -left-3 bg-rose-500 hover:bg-rose-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-md border border-white focus:outline-none" title="Delete">
            ✕
        </button>
        <button class="sticker-btn transform-btn absolute -bottom-3 -right-3 bg-violet-500 hover:bg-violet-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-md border border-white focus:outline-none cursor-se-resize" title="Resize & Rotate">
            ⤾
        </button>
    `;

    // Append to container
    container.appendChild(wrapper);
    
    // Select the newly added sticker
    selectSticker(wrapper);

    // Initial transform update
    updateStickerTransform(wrapper);

    // Setup event handlers
    const content = wrapper.querySelector('.sticker-content');
    const deleteBtn = wrapper.querySelector('.delete-btn');
    const transformBtn = wrapper.querySelector('.transform-btn');

    // 1. Deselect sticker when clicking elsewhere in the workspace
    wrapper.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        selectSticker(wrapper);
    });

    // 2. Dragging Logic
    content.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectSticker(wrapper);

        const startX = e.clientX;
        const startY = e.clientY;
        const initialX = wrapper.x;
        const initialY = wrapper.y;

        const onPointerMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            wrapper.x = initialX + dx;
            wrapper.y = initialY + dy;
            updateStickerTransform(wrapper);
        };

        const onPointerUp = () => {
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
        };

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        content.setPointerCapture(e.pointerId);
    });

    // 3. Scale and Rotate Logic
    transformBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const rect = content.getBoundingClientRect();
        // Center of the emoji in screen coordinates
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const startX = e.clientX;
        const startY = e.clientY;

        const initialDist = Math.hypot(startX - centerX, startY - centerY);
        const initialAngle = Math.atan2(startY - centerY, startX - centerX);
        const initialScale = wrapper.scale;
        const initialRotation = wrapper.rotation;

        const onPointerMove = (moveEvent) => {
            const currX = moveEvent.clientX;
            const currY = moveEvent.clientY;

            // Calculate distance and angle from center
            const currDist = Math.hypot(currX - centerX, currY - centerY);
            const currAngle = Math.atan2(currY - centerY, currX - centerX);

            // Compute new scale and rotation
            const scaleFactor = currDist / initialDist;
            wrapper.scale = Math.max(0.4, Math.min(3.5, initialScale * scaleFactor));
            
            const angleDiff = currAngle - initialAngle;
            wrapper.rotation = initialRotation + angleDiff * (180 / Math.PI);

            updateStickerTransform(wrapper);
        };

        const onPointerUp = () => {
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
        };

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        transformBtn.setPointerCapture(e.pointerId);
    });

    // 4. Delete Logic
    deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        wrapper.remove();
        if (activeSticker === wrapper) {
            activeSticker = null;
        }
    });
}

/**
 * Updates the CSS transform for a sticker wrapper.
 * @param {HTMLElement} wrapper 
 */
function updateStickerTransform(wrapper) {
    // Translate relative to its initial 50% left/top center anchor
    wrapper.style.transform = `translate(-50%, -50%) translate(${wrapper.x}px, ${wrapper.y}px) scale(${wrapper.scale}) rotate(${wrapper.rotation}deg)`;
}

/**
 * Sets the active sticker, showing its borders and control buttons.
 * @param {HTMLElement} wrapper 
 */
export function selectSticker(wrapper) {
    if (activeSticker) {
        activeSticker.classList.remove('selected');
    }
    activeSticker = wrapper;
    if (wrapper) {
        wrapper.classList.add('selected');
    }
}

/**
 * Deselects any currently selected sticker.
 */
export function deselectAllStickers() {
    if (activeSticker) {
        activeSticker.classList.remove('selected');
        activeSticker = null;
    }
}

/**
 * Creates an interactive text sticker and adds it to the workspace container.
 * @param {string} text - The text content.
 * @param {string} fontFamily - Selected font family.
 * @param {string} color - Selected hex color.
 * @param {HTMLElement} container - The workspace container element.
 */
export function addTextStickerToWorkspace(text, fontFamily, color, container) {
    const wrapper = document.createElement('div');
    wrapper.className = 'sticker-wrapper absolute select-none';
    
    // Default transformation parameters
    wrapper.style.left = '50%';
    wrapper.style.top = '50%';
    wrapper.style.transformOrigin = 'center center';
    
    // State properties stored directly on the element for canvas drawing
    wrapper.isText = true;
    wrapper.text = text;
    wrapper.fontFamily = fontFamily;
    wrapper.color = color;
    wrapper.x = 0;          // translate X
    wrapper.y = 0;          // translate Y
    wrapper.scale = 1.0;
    wrapper.rotation = 0;   // in degrees

    // Create text sticker HTML content
    wrapper.innerHTML = `
        <div class="sticker-content cursor-move select-none whitespace-nowrap p-2 font-bold leading-none select-none transition-transform hover:scale-102 active:scale-98" style="font-family: '${fontFamily}', sans-serif; color: ${color}; font-size: 32px;">
            ${text}
        </div>
        <button class="sticker-btn delete-btn absolute -top-3 -left-3 bg-rose-500 hover:bg-rose-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-md border border-white focus:outline-none" title="Delete">
            ✕
        </button>
        <button class="sticker-btn transform-btn absolute -bottom-3 -right-3 bg-violet-500 hover:bg-violet-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-md border border-white focus:outline-none cursor-se-resize" title="Resize & Rotate">
            ⤾
        </button>
    `;

    // Append to container
    container.appendChild(wrapper);
    
    // Select the newly added sticker
    selectSticker(wrapper);

    // Initial transform update
    updateStickerTransform(wrapper);

    // Setup event handlers
    const content = wrapper.querySelector('.sticker-content');
    const deleteBtn = wrapper.querySelector('.delete-btn');
    const transformBtn = wrapper.querySelector('.transform-btn');

    // 1. Deselect sticker when clicking elsewhere in the workspace
    wrapper.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        selectSticker(wrapper);
    });

    // 2. Dragging Logic
    content.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectSticker(wrapper);

        const startX = e.clientX;
        const startY = e.clientY;
        const initialX = wrapper.x;
        const initialY = wrapper.y;

        const onPointerMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            wrapper.x = initialX + dx;
            wrapper.y = initialY + dy;
            updateStickerTransform(wrapper);
        };

        const onPointerUp = () => {
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
        };

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        content.setPointerCapture(e.pointerId);
    });

    // 3. Scale and Rotate Logic
    transformBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const rect = content.getBoundingClientRect();
        // Center of the text in screen coordinates
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const startX = e.clientX;
        const startY = e.clientY;

        const initialDist = Math.hypot(startX - centerX, startY - centerY);
        const initialAngle = Math.atan2(startY - centerY, startX - centerX);
        const initialScale = wrapper.scale;
        const initialRotation = wrapper.rotation;

        const onPointerMove = (moveEvent) => {
            const currX = moveEvent.clientX;
            const currY = moveEvent.clientY;

            // Calculate distance and angle from center
            const currDist = Math.hypot(currX - centerX, currY - centerY);
            const currAngle = Math.atan2(currY - centerY, currX - centerX);

            // Compute new scale and rotation
            const scaleFactor = currDist / initialDist;
            wrapper.scale = Math.max(0.4, Math.min(3.5, initialScale * scaleFactor));
            
            const angleDiff = currAngle - initialAngle;
            wrapper.rotation = initialRotation + angleDiff * (180 / Math.PI);

            updateStickerTransform(wrapper);
        };

        const onPointerUp = () => {
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
        };

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        transformBtn.setPointerCapture(e.pointerId);
    });

    // 4. Delete Logic
    deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        wrapper.remove();
        if (activeSticker === wrapper) {
            activeSticker = null;
        }
    });
}
