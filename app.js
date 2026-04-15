const params = new URLSearchParams(window.location.search);
const id = params.get("id") || "meeru";

let scene, camera, renderer, controls, currentObj;

// LOAD MENU
fetch(`data/${id}.json`)
.then(res => res.json())
.then(data => {
  document.getElementById("header").innerText = data.restaurant;

  const menu = document.getElementById("menu");

  data.items.forEach(item => {
    const div = document.createElement("div");
    div.className = "item";
    div.innerText = item.name;

    div.onclick = () => loadItem(item);

    menu.appendChild(div);
  });
});

function initScene() {
  scene = new THREE.Scene();
  scene.background = null;
  camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);

  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("canvas"), alpha: true ,preserveDrawingBuffer: true});
  renderer.setClearColor(0x000000, 0); // Is se canvas transparent ho jayega
  renderer.setSize(window.innerWidth, window.innerHeight);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const light = new THREE.HemisphereLight(0xffffff, 0x444444);
  scene.add(light);
  camera.position.z = 3;
}

// LOAD ITEM (VIDEO OR 3D)
function loadItem(item) {
  document.getElementById("menu").style.display = "none";
  document.getElementById("viewer").classList.remove("hidden");

  initScene();
  startAR();

  if(item.type === "video") {
    const video = document.createElement("video");
    video.src = `videos/${item.src}`;
    video.loop = true;
    video.muted = true;
    video.play();

    const texture = new THREE.VideoTexture(video);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(2,2),
      new THREE.MeshBasicMaterial({ map: texture })
    );

    currentObj = plane;
    scene.add(plane);

  } else {
    const loader = new THREE.GLTFLoader();
    loader.load(`models/${item.src}`, gltf => {
      currentObj = gltf.scene;
      scene.add(currentObj);
    });
  }

  animate();
}

// LOOP
function animate() {
  requestAnimationFrame(animate);

  //if(currentObj) currentObj.rotation.y += 0.005;

  controls.update();
  renderer.render(scene, camera);
}

// BACK
function goBack() {
  // Viewer chhupao
  document.getElementById("viewer").classList.add("hidden");
  
  // Menu wapis lao
  document.getElementById("menu").style.display = "block";
  
  // Camera band karo
  const video = document.getElementById("camera");
  video.classList.add("hidden");
  if (video.srcObject) {
    video.srcObject.getTracks().forEach(track => track.stop());
  }
}

// BASIC AR (Camera ON)
// MODIFIED AR FUNCTION (Back Camera Support)
let currentFacingMode = "environment"; // Default start with back camera

function startAR() {
  const video = document.getElementById("camera");
  video.classList.remove("hidden");
  openCamera(currentFacingMode);
}

async function openCamera(mode) {
  const video = document.getElementById("camera");

  // 1. Purani saari camera tracks ko mukammal band karein (Flash stop karne ke liye)
  if (video.srcObject) {
    const tracks = video.srcObject.getTracks();
    tracks.forEach(track => {
      track.stop();
      console.log("Stopped track:", track.label);
    });
    video.srcObject = null; // Stream ko khali karein
  }

  // 2. Chota sa delay dein taake hardware release ho jaye
  await new Promise(resolve => setTimeout(resolve, 300));

  const constraints = {
    video: {
      facingMode: mode, // Mobile switch ke liye zaroori hai
      width: { ideal: 1280 },
      height: { ideal: 720 }
    }
  };

  // 3. Naya camera on karein
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = stream;
    console.log("Started new camera mode:", mode);
  } catch (err) {
    console.error("Camera Error:", err);
    // Agar mode switch fail ho to default try karein
    const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = fallbackStream;
  }
}

function switchCamera() {
  // Toggle mode
  currentFacingMode = (currentFacingMode === "environment") ? "user" : "environment";
  console.log("Switching to:", currentFacingMode);
  openCamera(currentFacingMode);
}

let snapBtn = document.getElementById("snap-btn"); 
let pressTimer;
let isRecording = false;
let mediaRecorder;
let recordedChunks = [];

// Events for Desktop & Mobile
if(snapBtn) {
    snapBtn.addEventListener("mousedown", startPress);
    snapBtn.addEventListener("touchstart", startPress);
    snapBtn.addEventListener("mouseup", endPress);
    snapBtn.addEventListener("touchend", endPress);
}
function startPress(e) {
    e.preventDefault();
    snapBtn.style.transform = "scale(1.2)"; // Visual feedback
    
    // 500ms tak daba ke rakha to recording shuru
    pressTimer = setTimeout(() => {
        startRecording();
        isRecording = true;
        snapBtn.style.backgroundColor = "red"; // Recording indicator
    }, 500);
}

function endPress(e) {
    clearTimeout(pressTimer);
    snapBtn.style.transform = "scale(1)";
    snapBtn.style.backgroundColor = "rgba(255,255,255,0.3)";

    if (isRecording) {
        stopRecording();
        isRecording = false;
    } else {
        takePhoto(); // Agar jaldi chor diya to photo
    }
}

// PHOTO FUNCTION
// 3. Photo Function (Camera + Model Merge)
function takePhoto() {
    const video = document.getElementById("camera");
    const canvas = document.getElementById("canvas");

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = video.videoWidth;
    tempCanvas.height = video.videoHeight;
    const ctx = tempCanvas.getContext("2d");

    // Camera draw karein
    ctx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
    
    // Model draw karein (Canvas size ko adjust karte hue)
    ctx.drawImage(canvas, 0, 0, tempCanvas.width, tempCanvas.height);

    const link = document.createElement("a");
    link.download = "meeru_ar_snap.jpg";
    link.href = tempCanvas.toDataURL("image/jpg");
    link.click();
}

async function openCamera(mode) {
    const video = document.getElementById("camera");

    if (video.srcObject) {
        video.srcObject.getTracks().forEach(track => track.stop());
    }

    await new Promise(resolve => setTimeout(resolve, 300));

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        video.srcObject = stream;

        // --- YE NEW LOGIC HAI ---
        // Video ko Three.js texture banayein aur scene background mein dalein
        const videoTexture = new THREE.VideoTexture(video);
        scene.background = videoTexture; 
        // -----------------------

    } catch (err) {
        console.error("Camera Error:", err);
    }
}

// 4. Video Recording
function startRecording() {
    recordedChunks = [];
    const stream = renderer.domElement.captureStream(30);
    const options = { mimeType: 'video/mp4; codecs=vp9' };
    mediaRecorder = new MediaRecorder(stream);
    
    mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunks.push(e.data);
    };
    
    mediaRecorder.onstop = saveVideo;
    mediaRecorder.start();
}

function stopRecording() {
    if(mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
    }
}

function saveVideo() {
    const blob = new Blob(recordedChunks, { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meeru_ar_video.mp4';
    a.click();
}