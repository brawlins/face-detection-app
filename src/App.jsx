import { useState, useRef, useEffect } from 'react'
import * as faceapi from 'face-api.js'
import './App.css'

function App() {
  const [uploadedImage, setUploadedImage] = useState(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [detectedFaces, setDetectedFaces] = useState([])
  const [modelsLoaded, setModelsLoaded] = useState(false)
  const [isDetecting, setIsDetecting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [selectedFaceIndex, setSelectedFaceIndex] = useState(null)
  const [faceData, setFaceData] = useState({}) // Stores { index: { label: string, box: {...} } }
  const [labelInput, setLabelInput] = useState('')
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 0 })
  const imageRef = useRef(null)
  const canvasRef = useRef(null)

  // Load face-api models on mount
  useEffect(() => {
    const loadModels = async () => {
      try {
        // Load SSD MobileNet model - more accurate than tiny face detector
        await faceapi.nets.ssdMobilenetv1.loadFromUri('/')
        console.log('SSD MobileNet model loaded successfully')
        setModelsLoaded(true)
      } catch (error) {
        console.error('Error loading models:', error)
      }
    }
    loadModels()
    
    // Load face data from localStorage
    const savedFaceData = localStorage.getItem('faceData')
    if (savedFaceData) {
      setFaceData(JSON.parse(savedFaceData))
    }
  }, [])

  const processImageFile = (file) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setUploadedImage(e.target.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleImageUpload = (event) => {
    const file = event.target.files[0]
    processImageFile(file)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    
    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      processImageFile(files[0])
    }
  }

  const handleClearImage = () => {
    setUploadedImage(null)
    setDetectedFaces([])
  }

  const handleClearBoxes = () => {
    setDetectedFaces([])
    setFaceData({})
    setSelectedFaceIndex(null)
    localStorage.removeItem('faceData')
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d')
      ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
    }
  }

  const handleCanvasClick = (e) => {
    if (!canvasRef.current || !imageRef.current || !isEditMode) return
    
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    const img = imageRef.current
    const { width, height } = img.getBoundingClientRect()
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    // Check which box was clicked
    for (let i = 0; i < detectedFaces.length; i++) {
      const box = detectedFaces[i].box
      const scaledX = box.x * scaleX
      const scaledY = box.y * scaleY
      const scaledWidth = box.width * scaleX
      const scaledHeight = box.height * scaleY
      
      if (x >= scaledX && x <= scaledX + scaledWidth &&
          y >= scaledY && y <= scaledY + scaledHeight) {
        setSelectedFaceIndex(i)
        setLabelInput(faceData[i]?.label || '')
        
        // Calculate panel position - place to the right of the box
        setPanelPosition({
          top: scaledY,
          left: scaledX + scaledWidth + 10 // 10px gap from the box
        })
        return
      }
    }
  }

  const handleSaveLabel = () => {
    if (selectedFaceIndex === null) return
    
    const selectedFace = detectedFaces[selectedFaceIndex]
    const newFaceData = { 
      ...faceData, 
      [selectedFaceIndex]: {
        label: labelInput,
        box: selectedFace.box
      }
    }
    setFaceData(newFaceData)
    localStorage.setItem('faceData', JSON.stringify(newFaceData))
    setSelectedFaceIndex(null)
    setLabelInput('')
  }

  const handleDeleteBox = () => {
    if (selectedFaceIndex === null) return
    
    const newFaces = detectedFaces.filter((_, i) => i !== selectedFaceIndex)
    const newFaceData = { ...faceData }
    delete newFaceData[selectedFaceIndex]
    
    // Reindex face data
    const reindexedFaceData = {}
    Object.keys(newFaceData).forEach(key => {
      const index = parseInt(key)
      if (index > selectedFaceIndex) {
        reindexedFaceData[index - 1] = newFaceData[key]
      } else if (index < selectedFaceIndex) {
        reindexedFaceData[index] = newFaceData[key]
      }
    })
    
    setDetectedFaces(newFaces)
    setFaceData(reindexedFaceData)
    localStorage.setItem('faceData', JSON.stringify(reindexedFaceData))
    setSelectedFaceIndex(null)
    setLabelInput('')
  }

  const handleDetectFaces = async () => {
    if (!imageRef.current || !modelsLoaded) {
      console.log('Cannot detect: imageRef:', !!imageRef.current, 'modelsLoaded:', modelsLoaded)
      return
    }
    
    setIsDetecting(true)
    try {
      console.log('Starting face detection with SSD MobileNet...')
      const detections = await faceapi.detectAllFaces(
        imageRef.current,
        new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 })
      )
      console.log('Detections found:', detections.length, detections)
      setDetectedFaces(detections)
      
      if (detections.length > 0) {
        drawFaceBoxes(detections)
      } else {
        console.log('No faces detected - try adjusting the image or using a clearer photo')
      }
    } catch (error) {
      console.error('Error detecting faces:', error)
    } finally {
      setIsDetecting(false)
    }
  }

  const drawFaceBoxes = (detections) => {
    if (!canvasRef.current || !imageRef.current) {
      console.log('Cannot draw: canvas or image ref missing')
      return
    }
    
    const canvas = canvasRef.current
    const img = imageRef.current
    const { width, height } = img.getBoundingClientRect()
    
    // Set canvas dimensions to match displayed image size
    canvas.width = width
    canvas.height = height
    
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    
    console.log('Drawing boxes on canvas:', canvas.width, 'x', canvas.height)
    
    // Calculate scale factors
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    detections.forEach((detection, index) => {
      const box = detection.box
      const isLabeled = faceData[index]?.label
      
      // Scale the box coordinates to match displayed size
      ctx.strokeStyle = isLabeled ? '#fbbf24' : '#22c55e' // gold for labeled, green for unlabeled
      ctx.lineWidth = 3
      ctx.strokeRect(
        box.x * scaleX, 
        box.y * scaleY, 
        box.width * scaleX, 
        box.height * scaleY
      )
      
      // Draw label if exists
      if (isLabeled) {
        const labelText = faceData[index].label
        ctx.font = 'bold 16px system-ui, sans-serif'
        const textMetrics = ctx.measureText(labelText)
        const textWidth = textMetrics.width
        const padding = 6
        const labelX = box.x * scaleX
        const labelY = box.y * scaleY - 8
        
        // Draw yellow background
        ctx.fillStyle = '#fbbf24'
        ctx.fillRect(
          labelX - padding / 2,
          labelY - 20,
          textWidth + padding,
          24
        )
        
        // Draw black text
        ctx.fillStyle = '#000000'
        ctx.fillText(labelText, labelX, labelY)
      }
      
      console.log('Drew box:', box)
    })
  }

  // Update canvas when image loads or detections change
  useEffect(() => {
    if (detectedFaces.length > 0 && imageRef.current && canvasRef.current) {
      console.log('useEffect: redrawing boxes')
      drawFaceBoxes(detectedFaces)
    }
  }, [detectedFaces, faceData])

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 py-12 px-4">
      <div className="max-w-7xl w-full mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">Face Detection App</h1>
          <p className="text-gray-300">Upload an image to detect and label faces</p>
        </div>

        <div className="bg-gray-800 rounded-lg shadow-2xl p-8 border border-gray-700">
          {!uploadedImage ? (
            <div className="space-y-4">
              <div 
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  isDragging 
                    ? 'border-indigo-500 bg-indigo-500/10' 
                    : 'border-gray-600 hover:border-indigo-400'
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <svg
                  className="mx-auto h-12 w-12 text-gray-500"
                  stroke="currentColor"
                  fill="none"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="mt-4">
                  <label
                    htmlFor="file-upload"
                    className="cursor-pointer inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 transition-colors"
                  >
                    Choose Image
                    <input
                      id="file-upload"
                      name="file-upload"
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>
                <p className="mt-2 text-sm text-gray-400">PNG, JPG, GIF up to 10MB</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Image Display with Canvas Overlay */}
              <div className="relative inline-block w-full">
                <img
                  ref={imageRef}
                  src={uploadedImage}
                  alt="Uploaded"
                  className="w-full h-auto rounded-lg shadow-md block"
                  onLoad={() => {
                    if (canvasRef.current && imageRef.current) {
                      const { width, height } = imageRef.current.getBoundingClientRect()
                      canvasRef.current.width = width
                      canvasRef.current.height = height
                      canvasRef.current.style.width = `${width}px`
                      canvasRef.current.style.height = `${height}px`
                    }
                  }}
                />
                <canvas
                  ref={canvasRef}
                  className={`absolute top-0 left-0 rounded-lg ${isEditMode ? 'cursor-pointer' : 'pointer-events-none'}`}
                  style={{ zIndex: 10 }}
                  onClick={handleCanvasClick}
                />
                
                {/* Edit Panel - Floating next to selected face */}
                {selectedFaceIndex !== null && isEditMode && (
                  <div 
                    className="absolute bg-gray-700 border border-gray-600 rounded-lg p-4 space-y-3 shadow-2xl"
                    style={{
                      top: `${panelPosition.top}px`,
                      left: `${panelPosition.left}px`,
                      zIndex: 20,
                      minWidth: '280px'
                    }}
                  >
                    <h3 className="text-white font-semibold text-lg">Edit Face Label</h3>
                    <div className="space-y-2">
                      <label className="text-gray-300 text-sm block">Person Name</label>
                      <input
                        type="text"
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="Enter name..."
                        className="w-full px-4 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        onKeyPress={(e) => e.key === 'Enter' && handleSaveLabel()}
                        autoFocus
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleSaveLabel}
                        className="flex-1 px-3 py-2 bg-green-600 text-white rounded-md hover:bg-green-500 transition-colors font-medium text-sm"
                      >
                        Save
                      </button>
                      <button
                        onClick={handleDeleteBox}
                        className="flex-1 px-3 py-2 bg-red-600 text-white rounded-md hover:bg-red-500 transition-colors font-medium text-sm"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => {
                          setSelectedFaceIndex(null)
                          setLabelInput('')
                        }}
                        className="px-3 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-500 transition-colors font-medium text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons and Mode Toggle */}
              <div className="flex justify-between items-center">
                <div className="flex gap-4">
                  {isEditMode && (
                    <>
                      <button
                        onClick={handleDetectFaces}
                        disabled={isDetecting || !modelsLoaded}
                        className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isDetecting ? 'Detecting...' : 'Auto Detect Faces'}
                      </button>
                      {detectedFaces.length > 0 && (
                        <button
                          onClick={handleClearBoxes}
                          className="px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-500 transition-colors"
                        >
                          Clear All
                        </button>
                      )}
                    </>
                  )}
                  {!isEditMode && (
                    <button
                      onClick={handleClearImage}
                      className="px-6 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-600 transition-colors border border-gray-600"
                    >
                      Upload Different Image
                    </button>
                  )}
                </div>

                {/* Mode Toggle */}
                <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden shadow-lg">
                  <button
                    onClick={() => setIsEditMode(false)}
                    className={`px-6 py-2 text-sm font-medium transition-colors ${
                      !isEditMode 
                        ? 'text-white' 
                        : 'text-gray-400 hover:text-gray-300'
                    }`}
                    style={{
                      backgroundColor: !isEditMode ? 'rgb(55, 65, 81)' : 'rgba(17, 24, 39, 0.9)'
                    }}
                  >
                    View
                  </button>
                  <button
                    onClick={() => setIsEditMode(true)}
                    className={`px-6 py-2 text-sm font-medium transition-colors ${
                      isEditMode 
                        ? 'text-white' 
                        : 'text-gray-400 hover:text-gray-300'
                    }`}
                    style={{
                      backgroundColor: isEditMode ? 'rgb(34, 197, 94)' : 'rgba(17, 24, 39, 0.9)'
                    }}
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
