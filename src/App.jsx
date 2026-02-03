import React, { useState, useRef, useEffect } from 'react'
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
  const [faceData, setFaceData] = useState({}) // Stores { index: { label: string, box: {...}, isManual: boolean } }
  const [labelInput, setLabelInput] = useState('')
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 0 })
  const [cursorStyle, setCursorStyle] = useState('default')
  const [tempDragBox, setTempDragBox] = useState(null) // Temporary box position during drag
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [hoveredFaceIndex, setHoveredFaceIndex] = useState(null) // For View mode hover
  const [hoverOpacity, setHoverOpacity] = useState(0) // For fade in/out animation
  const isDraggingRef = useRef(false)
  const dragOperationRef = useRef(null) // { type: 'move'|'resize', edge: 'n'|'s'|'e'|'w'|'ne'|'nw'|'se'|'sw', startX, startY, originalBox }
  const tempBoxRef = useRef(null)
  const panelPosRef = useRef({ top: 0, left: 0 })
  const animationFrameRef = useRef(null)
  const imageRef = useRef(null)
  const canvasRef = useRef(null)
  const lastHoveredIndexRef = useRef(null) // Remember last hovered for fade out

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

  const getBoxInteractionType = (x, y, box, scaleX, scaleY) => {
    const scaledX = box.x * scaleX
    const scaledY = box.y * scaleY
    const scaledWidth = box.width * scaleX
    const scaledHeight = box.height * scaleY
    const handleSize = 10
    
    // Check corners first
    if (x >= scaledX - handleSize && x <= scaledX + handleSize &&
        y >= scaledY - handleSize && y <= scaledY + handleSize) {
      return { type: 'resize', edge: 'nw', cursor: 'nw-resize' }
    }
    if (x >= scaledX + scaledWidth - handleSize && x <= scaledX + scaledWidth + handleSize &&
        y >= scaledY - handleSize && y <= scaledY + handleSize) {
      return { type: 'resize', edge: 'ne', cursor: 'ne-resize' }
    }
    if (x >= scaledX - handleSize && x <= scaledX + handleSize &&
        y >= scaledY + scaledHeight - handleSize && y <= scaledY + scaledHeight + handleSize) {
      return { type: 'resize', edge: 'sw', cursor: 'sw-resize' }
    }
    if (x >= scaledX + scaledWidth - handleSize && x <= scaledX + scaledWidth + handleSize &&
        y >= scaledY + scaledHeight - handleSize && y <= scaledY + scaledHeight + handleSize) {
      return { type: 'resize', edge: 'se', cursor: 'se-resize' }
    }
    
    // Check edges
    if (x >= scaledX - handleSize && x <= scaledX + handleSize &&
        y >= scaledY && y <= scaledY + scaledHeight) {
      return { type: 'resize', edge: 'w', cursor: 'ew-resize' }
    }
    if (x >= scaledX + scaledWidth - handleSize && x <= scaledX + scaledWidth + handleSize &&
        y >= scaledY && y <= scaledY + scaledHeight) {
      return { type: 'resize', edge: 'e', cursor: 'ew-resize' }
    }
    if (y >= scaledY - handleSize && y <= scaledY + handleSize &&
        x >= scaledX && x <= scaledX + scaledWidth) {
      return { type: 'resize', edge: 'n', cursor: 'ns-resize' }
    }
    if (y >= scaledY + scaledHeight - handleSize && y <= scaledY + scaledHeight + handleSize &&
        x >= scaledX && x <= scaledX + scaledWidth) {
      return { type: 'resize', edge: 's', cursor: 'ns-resize' }
    }
    
    // Check if inside box (for moving)
    if (x >= scaledX && x <= scaledX + scaledWidth &&
        y >= scaledY && y <= scaledY + scaledHeight) {
      return { type: 'move', cursor: 'move' }
    }
    
    return null
  }

  const updatePanelPosition = (box, scaleX, scaleY) => {
    const scaledX = box.x * scaleX
    const scaledY = box.y * scaleY
    const scaledWidth = box.width * scaleX
    
    setPanelPosition({
      top: scaledY,
      left: scaledX + scaledWidth + 10
    })
  }

  const handleCanvasHover = (e) => {
    if (!canvasRef.current || !imageRef.current || isEditMode || detectedFaces.length === 0) return
    
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    const img = imageRef.current
    const { width, height } = img.getBoundingClientRect()
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    // Check which box is being hovered
    let foundIndex = null
    for (let i = 0; i < detectedFaces.length; i++) {
      const savedBox = faceData[i]?.box
      if (!savedBox) continue // Only show saved boxes in View mode
      
      const scaledX = savedBox.x * scaleX
      const scaledY = savedBox.y * scaleY
      const scaledWidth = savedBox.width * scaleX
      const scaledHeight = savedBox.height * scaleY
      
      if (x >= scaledX && x <= scaledX + scaledWidth &&
          y >= scaledY && y <= scaledY + scaledHeight) {
        foundIndex = i
        break
      }
    }
    
    setHoveredFaceIndex(foundIndex)
  }

  const handleCanvasMouseDown = (e) => {
    if (!canvasRef.current || !imageRef.current || !isEditMode) return
    
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    const img = imageRef.current
    const { width, height } = img.getBoundingClientRect()
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    // Check which box was clicked and what type of interaction
    for (let i = 0; i < detectedFaces.length; i++) {
      // Use tempDragBox if it exists and we're on the selected face, otherwise use the detected box
      const box = (i === selectedFaceIndex && tempDragBox) ? tempDragBox : detectedFaces[i].box
      const interaction = getBoxInteractionType(x, y, box, scaleX, scaleY)
      
      if (interaction) {
        setSelectedFaceIndex(i)
        setLabelInput(faceData[i]?.label || '')
        updatePanelPosition(box, scaleX, scaleY)
        
        dragOperationRef.current = {
          type: interaction.type,
          edge: interaction.edge,
          startX: x,
          startY: y,
          originalBox: { 
            x: box.x, 
            y: box.y, 
            width: box.width, 
            height: box.height 
          },
          scaleX,
          scaleY
        }
        
        return
      }
    }
    
    // If no box was clicked, create a new manual box centered on the click
    const defaultBoxSize = 150 // pixels in original image coordinates
    const clickX = x / scaleX
    const clickY = y / scaleY
    
    const newBox = {
      x: clickX - defaultBoxSize / 2,
      y: clickY - defaultBoxSize / 2,
      width: defaultBoxSize,
      height: defaultBoxSize
    }
    
    // Add the new box to detectedFaces
    const newFace = {
      detection: null,
      box: newBox,
      score: null,
      isManual: true
    }
    
    const newFaces = [...detectedFaces, newFace]
    setDetectedFaces(newFaces)
    
    // Select the new box
    const newIndex = newFaces.length - 1
    setSelectedFaceIndex(newIndex)
    setLabelInput('')
    updatePanelPosition(newBox, scaleX, scaleY)
    
    // Mark as manual in faceData
    const newFaceData = {
      ...faceData,
      [newIndex]: {
        label: '',
        box: newBox,
        isManual: true
      }
    }
    setFaceData(newFaceData)
  }

  const handleCanvasMouseMove = (e) => {
    if (!canvasRef.current || !imageRef.current || !isEditMode) return
    
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    
    const img = imageRef.current
    const { width, height } = img.getBoundingClientRect()
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    // Handle dragging
    if (dragOperationRef.current && selectedFaceIndex !== null) {
      // Set dragging flag on first move
      if (!isDraggingRef.current) {
        isDraggingRef.current = true
      }
      
      const deltaX = x - dragOperationRef.current.startX
      const deltaY = y - dragOperationRef.current.startY
      const origBox = dragOperationRef.current.originalBox
      let newBox = { 
        x: origBox.x,
        y: origBox.y,
        width: origBox.width,
        height: origBox.height
      }
      
      if (dragOperationRef.current.type === 'move') {
        newBox.x = origBox.x + deltaX / scaleX
        newBox.y = origBox.y + deltaY / scaleY
      } else if (dragOperationRef.current.type === 'resize') {
        const edge = dragOperationRef.current.edge
        
        if (edge.includes('w')) {
          const newWidth = origBox.width - deltaX / scaleX
          if (newWidth > 20) {
            newBox.x = origBox.x + deltaX / scaleX
            newBox.width = newWidth
          }
        }
        if (edge.includes('e')) {
          const newWidth = origBox.width + deltaX / scaleX
          if (newWidth > 20) {
            newBox.width = newWidth
          }
        }
        if (edge.includes('n')) {
          const newHeight = origBox.height - deltaY / scaleY
          if (newHeight > 20) {
            newBox.y = origBox.y + deltaY / scaleY
            newBox.height = newHeight
          }
        }
        if (edge.includes('s')) {
          const newHeight = origBox.height + deltaY / scaleY
          if (newHeight > 20) {
            newBox.height = newHeight
          }
        }
      }
      
      tempBoxRef.current = newBox
      
      // Update panel position in ref (not state) during drag
      panelPosRef.current = {
        top: newBox.y * scaleY,
        left: (newBox.x + newBox.width) * scaleX + 10
      }
      
      // Throttle canvas drawing with requestAnimationFrame
      if (animationFrameRef.current) {
        return // Skip this frame if already pending
      }
      
      animationFrameRef.current = requestAnimationFrame(() => {
        animationFrameRef.current = null
        
        // Draw directly to canvas
        const ctx = canvas.getContext('2d')
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        
        // Redraw all boxes
        detectedFaces.forEach((detection, index) => {
        if (!detection || !detection.box) return
        
        const box = (index === selectedFaceIndex && tempBoxRef.current) ? tempBoxRef.current : detection.box
        const isLabeled = faceData[index]?.label
        const isSelected = index === selectedFaceIndex
        
        const scaledX = box.x * scaleX
        const scaledY = box.y * scaleY
        const scaledWidth = box.width * scaleX
        const scaledHeight = box.height * scaleY
        
        // Draw box with color based on state
        const isManual = faceData[index]?.isManual || false
        let boxColor
        if (isLabeled) {
          boxColor = '#fbbf24' // yellow for labeled (both manual and auto)
        } else if (isManual) {
          boxColor = '#ef4444' // red for manual unlabeled
        } else {
          boxColor = '#22c55e' // green for auto-detected unlabeled
        }
        ctx.strokeStyle = boxColor
        ctx.lineWidth = isSelected ? 4 : 3
        ctx.strokeRect(scaledX, scaledY, scaledWidth, scaledHeight)
        
        // Draw resize handles on selected box
        if (isSelected) {
          const handleSize = 8
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = '#3b82f6'
          ctx.lineWidth = 2
          
          const corners = [
            [scaledX, scaledY],
            [scaledX + scaledWidth, scaledY],
            [scaledX, scaledY + scaledHeight],
            [scaledX + scaledWidth, scaledY + scaledHeight]
          ]
          corners.forEach(([cx, cy]) => {
            ctx.fillRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize)
            ctx.strokeRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize)
          })
          
          const edges = [
            [scaledX + scaledWidth / 2, scaledY],
            [scaledX + scaledWidth / 2, scaledY + scaledHeight],
            [scaledX, scaledY + scaledHeight / 2],
            [scaledX + scaledWidth, scaledY + scaledHeight / 2]
          ]
          edges.forEach(([ex, ey]) => {
            ctx.fillRect(ex - handleSize / 2, ey - handleSize / 2, handleSize, handleSize)
            ctx.strokeRect(ex - handleSize / 2, ey - handleSize / 2, handleSize, handleSize)
          })
        }
        
        // Draw label
        if (isLabeled) {
          const labelText = faceData[index].label
          ctx.font = 'bold 16px system-ui, sans-serif'
          const textMetrics = ctx.measureText(labelText)
          const textWidth = textMetrics.width
          const padding = 6
          const labelX = scaledX
          const labelY = scaledY - 8
          
          ctx.fillStyle = '#fbbf24'
          ctx.fillRect(labelX - padding / 2, labelY - 20, textWidth + padding, 24)
          ctx.fillStyle = '#000000'
          ctx.fillText(labelText, labelX, labelY)
        }
      })
      
      // Update edit panel position directly in DOM
      const editPanel = document.querySelector('[data-edit-panel]')
      if (editPanel && selectedFaceIndex !== null) {
        editPanel.style.top = `${panelPosRef.current.top}px`
        editPanel.style.left = `${panelPosRef.current.left}px`
      }
      })
      
      return
    }
    
    // Don't update cursor or do anything else that triggers re-renders during drag
    if (isDraggingRef.current) {
      return
    }
    
    // Update cursor based on hover position
    if (selectedFaceIndex !== null && detectedFaces[selectedFaceIndex]) {
      const box = detectedFaces[selectedFaceIndex].box
      const interaction = getBoxInteractionType(x, y, box, scaleX, scaleY)
      setCursorStyle(interaction ? interaction.cursor : 'default')
    } else {
      // Check if hovering over any box
      for (let i = 0; i < detectedFaces.length; i++) {
        if (!detectedFaces[i] || !detectedFaces[i].box) continue
        const box = detectedFaces[i].box
        const interaction = getBoxInteractionType(x, y, box, scaleX, scaleY)
        if (interaction) {
          setCursorStyle('pointer')
          return
        }
      }
      setCursorStyle('default')
    }
  }

  const handleCanvasMouseUp = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    
    if (isDraggingRef.current && tempBoxRef.current) {
      // Only mark as changed if box actually moved
      const originalBox = dragOperationRef.current?.originalBox
      if (originalBox && 
          (Math.abs(tempBoxRef.current.x - originalBox.x) > 0.1 ||
           Math.abs(tempBoxRef.current.y - originalBox.y) > 0.1 ||
           Math.abs(tempBoxRef.current.width - originalBox.width) > 0.1 ||
           Math.abs(tempBoxRef.current.height - originalBox.height) > 0.1)) {
        setTempDragBox(tempBoxRef.current)
        setHasUnsavedChanges(true)
        setPanelPosition(panelPosRef.current)
      }
      tempBoxRef.current = null
    }
    isDraggingRef.current = false
    dragOperationRef.current = null
    
    // State update will trigger useEffect to redraw
  }

  const handleSaveLabel = () => {
    if (selectedFaceIndex === null) return
    
    const selectedFace = detectedFaces[selectedFaceIndex]
    const finalBox = tempDragBox || selectedFace.box
    const isManual = selectedFace.isManual || faceData[selectedFaceIndex]?.isManual || false
    
    // Update detectedFaces if box was modified
    if (tempDragBox) {
      const newFaces = [...detectedFaces]
      const currentDetection = newFaces[selectedFaceIndex]
      newFaces[selectedFaceIndex] = {
        detection: currentDetection.detection,
        box: tempDragBox,
        score: currentDetection.score,
        isManual: isManual
      }
      setDetectedFaces(newFaces)
    }
    
    const newFaceData = { 
      ...faceData, 
      [selectedFaceIndex]: {
        label: labelInput,
        box: finalBox,
        isManual: isManual
      }
    }
    setFaceData(newFaceData)
    localStorage.setItem('faceData', JSON.stringify(newFaceData))
    setSelectedFaceIndex(null)
    setLabelInput('')
    setTempDragBox(null)
    setHasUnsavedChanges(false)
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
      
      // Preserve existing manual boxes
      const manualBoxes = detectedFaces.filter((face, index) => 
        face.isManual || faceData[index]?.isManual
      )
      
      // Get new auto-detected faces
      const detections = await faceapi.detectAllFaces(
        imageRef.current,
        new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 })
      )
      console.log('Detections found:', detections.length, detections)
      
      // Combine manual boxes with new auto-detected faces
      const combinedFaces = [...manualBoxes, ...detections]
      
      // Update faceData to preserve manual box data with correct indices
      const newFaceData = {}
      manualBoxes.forEach((face, index) => {
        // Find the original index of this manual box
        const originalIndex = detectedFaces.findIndex(f => f === face)
        if (originalIndex !== -1 && faceData[originalIndex]) {
          newFaceData[index] = faceData[originalIndex]
        }
      })
      
      setDetectedFaces(combinedFaces)
      setFaceData(newFaceData)
      localStorage.setItem('faceData', JSON.stringify(newFaceData))
      
      if (detections.length > 0) {
        drawFaceBoxes(combinedFaces)
      } else {
        console.log('No faces detected - try adjusting the image or using a clearer photo')
      }
    } catch (error) {
      console.error('Error detecting faces:', error)
    } finally {
      setIsDetecting(false)
    }
  }

  const drawFaceBoxes = (detections, selectedIndex = selectedFaceIndex, hoverIndex = hoveredFaceIndex) => {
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
    
    // In View mode, only draw the hovered box (or nothing if not hovering)
    if (!isEditMode) {
      const displayIndex = hoverIndex !== null ? hoverIndex : lastHoveredIndexRef.current
      if (displayIndex !== null && hoverOpacity > 0) {
        const scaleX = width / img.naturalWidth
        const scaleY = height / img.naturalHeight
        const savedBox = faceData[displayIndex]?.box
        const label = faceData[displayIndex]?.label
        
        if (savedBox) {
          const scaledX = savedBox.x * scaleX
          const scaledY = savedBox.y * scaleY
          const scaledWidth = savedBox.width * scaleX
          const scaledHeight = savedBox.height * scaleY
          
          // Apply opacity for fade effect
          ctx.globalAlpha = hoverOpacity
          
          // Draw box
          ctx.strokeStyle = '#fbbf24'
          ctx.lineWidth = 3
          ctx.strokeRect(scaledX, scaledY, scaledWidth, scaledHeight)
          
          // Draw label if exists
          if (label) {
            ctx.font = 'bold 16px system-ui, sans-serif'
            const textMetrics = ctx.measureText(label)
            const textWidth = textMetrics.width
            const padding = 6
            const labelX = scaledX
            const labelY = scaledY - 8
            
            ctx.fillStyle = '#fbbf24'
            ctx.fillRect(labelX - padding / 2, labelY - 20, textWidth + padding, 24)
            ctx.fillStyle = '#000000'
            ctx.fillText(label, labelX, labelY)
          }
          
          // Reset opacity
          ctx.globalAlpha = 1.0
        }
      }
      return // Don't draw anything else in View mode
    }
    
    console.log('Drawing boxes on canvas:', canvas.width, 'x', canvas.height)
    
    // Calculate scale factors
    const scaleX = width / img.naturalWidth
    const scaleY = height / img.naturalHeight
    
    detections.forEach((detection, index) => {
      // Use temp drag box if this is the selected box being dragged
      const box = (index === selectedFaceIndex && tempDragBox) 
        ? tempDragBox 
        : detection.box
      const isLabeled = faceData[index]?.label
      const isSelected = index === selectedFaceIndex
      
      const scaledX = box.x * scaleX
      const scaledY = box.y * scaleY
      const scaledWidth = box.width * scaleX
      const scaledHeight = box.height * scaleY
      
      // Scale the box coordinates to match displayed size
      const isManual = faceData[index]?.isManual || false
      let boxColor
      if (isLabeled) {
        boxColor = '#fbbf24' // yellow for labeled (both manual and auto)
      } else if (isManual) {
        boxColor = '#ef4444' // red for manual unlabeled
      } else {
        boxColor = '#22c55e' // green for auto-detected unlabeled
      }
      ctx.strokeStyle = boxColor
      ctx.lineWidth = isSelected ? 4 : 3
      ctx.strokeRect(scaledX, scaledY, scaledWidth, scaledHeight)
      
      // Draw resize handles on selected box
      if (isSelected) {
        const handleSize = 8
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#3b82f6'
        ctx.lineWidth = 2
        
        // Corner handles
        const corners = [
          [scaledX, scaledY], // nw
          [scaledX + scaledWidth, scaledY], // ne
          [scaledX, scaledY + scaledHeight], // sw
          [scaledX + scaledWidth, scaledY + scaledHeight] // se
        ]
        
        corners.forEach(([cx, cy]) => {
          ctx.fillRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize)
          ctx.strokeRect(cx - handleSize / 2, cy - handleSize / 2, handleSize, handleSize)
        })
        
        // Edge handles
        const edges = [
          [scaledX + scaledWidth / 2, scaledY], // n
          [scaledX + scaledWidth / 2, scaledY + scaledHeight], // s
          [scaledX, scaledY + scaledHeight / 2], // w
          [scaledX + scaledWidth, scaledY + scaledHeight / 2] // e
        ]
        
        edges.forEach(([ex, ey]) => {
          ctx.fillRect(ex - handleSize / 2, ey - handleSize / 2, handleSize, handleSize)
          ctx.strokeRect(ex - handleSize / 2, ey - handleSize / 2, handleSize, handleSize)
        })
      }
      
      // Draw label if exists
      if (isLabeled) {
        const labelText = faceData[index].label
        ctx.font = 'bold 16px system-ui, sans-serif'
        const textMetrics = ctx.measureText(labelText)
        const textWidth = textMetrics.width
        const padding = 6
        const labelX = scaledX
        const labelY = scaledY - 8
        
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
    })
  }

  // Update canvas when image loads or detections change
  useEffect(() => {
    if (detectedFaces.length > 0 && imageRef.current && canvasRef.current && !isDraggingRef.current) {
      drawFaceBoxes(detectedFaces)
    }
  }, [detectedFaces, faceData, selectedFaceIndex, tempDragBox, hoveredFaceIndex, isEditMode, hoverOpacity])

  // Handle ESC key to cancel editing
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && selectedFaceIndex !== null) {
        setSelectedFaceIndex(null)
        setLabelInput('')
        setTempDragBox(null)
        setHasUnsavedChanges(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedFaceIndex])

  // Animate hover opacity
  useEffect(() => {
    let animationId
    const targetOpacity = hoveredFaceIndex !== null ? 1 : 0
    
    // Remember which box to draw during fade out
    if (hoveredFaceIndex !== null) {
      lastHoveredIndexRef.current = hoveredFaceIndex
    }
    
    const animateOpacity = () => {
      setHoverOpacity(current => {
        const diff = targetOpacity - current
        if (Math.abs(diff) < 0.05) {
          if (targetOpacity === 0) {
            lastHoveredIndexRef.current = null // Clear after fade out
          }
          return targetOpacity
        }
        const newOpacity = current + diff * 0.2
        
        // Trigger redraw during animation
        if (canvasRef.current && imageRef.current && detectedFaces.length > 0) {
          drawFaceBoxes(detectedFaces)
        }
        
        return newOpacity
      })
      animationId = requestAnimationFrame(animateOpacity)
    }
    animationId = requestAnimationFrame(animateOpacity)
    return () => cancelAnimationFrame(animationId)
  }, [hoveredFaceIndex])

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 py-12 px-4">
      <div className="max-w-7xl w-full mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">
            Face Detection App
          </h1>
          <p className="text-gray-300">
            Upload an image to detect and label faces
          </p>
        </div>

        <div className="bg-gray-800 rounded-lg shadow-2xl p-8 border border-gray-700">
          {!uploadedImage ? (
            <div className="space-y-4">
              <div
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  isDragging
                    ? "border-indigo-500 bg-indigo-500/10"
                    : "border-gray-600 hover:border-indigo-400"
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
                <p className="mt-2 text-sm text-gray-400">
                  PNG, JPG, GIF up to 10MB
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Image Display with Canvas Overlay and Tagged People Panel */}
              <div className="flex gap-6">
                {/* Image Container */}
                <div className="flex-1">
                  <div className="relative inline-block w-full">
                    <img
                      ref={imageRef}
                      src={uploadedImage}
                      alt="Uploaded"
                      className="w-full h-auto rounded-lg shadow-md block"
                      onLoad={() => {
                        if (canvasRef.current && imageRef.current) {
                          const { width, height } =
                            imageRef.current.getBoundingClientRect();
                          canvasRef.current.width = width;
                          canvasRef.current.height = height;
                          canvasRef.current.style.width = `${width}px`;
                          canvasRef.current.style.height = `${height}px`;
                        }
                      }}
                    />
                    <canvas
                      ref={canvasRef}
                      className="absolute top-0 left-0 rounded-lg"
                      style={{
                        zIndex: 10,
                        cursor: isEditMode ? cursorStyle : "default",
                      }}
                      onMouseDown={handleCanvasMouseDown}
                      onMouseMove={
                        isEditMode ? handleCanvasMouseMove : handleCanvasHover
                      }
                      onMouseUp={handleCanvasMouseUp}
                      onMouseLeave={(e) => {
                        if (isEditMode) {
                          handleCanvasMouseUp();
                        } else {
                          setHoveredFaceIndex(null);
                        }
                      }}
                    />

                    {/* Edit Panel - Floating next to selected face */}
                    {selectedFaceIndex !== null && isEditMode && (
                      <div
                        data-edit-panel
                        className="absolute bg-gray-700 border border-gray-600 rounded-lg p-4 space-y-3 shadow-2xl"
                        style={{
                          top: `${panelPosition.top}px`,
                          left: `${panelPosition.left}px`,
                          zIndex: 20,
                          minWidth: "280px",
                        }}
                      >
                        <h3 className="text-white font-semibold text-lg">
                          Edit Face Label
                          {hasUnsavedChanges && (
                            <span className="text-yellow-400 text-sm ml-2">
                              *
                            </span>
                          )}
                        </h3>
                        <div className="space-y-2">
                          <label className="text-gray-300 text-sm block">
                            Person Name
                          </label>
                          <input
                            type="text"
                            value={labelInput}
                            onChange={(e) => setLabelInput(e.target.value)}
                            placeholder="Enter name..."
                            className="w-full px-4 py-2 bg-gray-800 border border-gray-600 rounded-md text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            onKeyPress={(e) =>
                              e.key === "Enter" && handleSaveLabel()
                            }
                            autoFocus
                          />
                        </div>
                        {hasUnsavedChanges && (
                          <p className="text-yellow-400 text-xs">
                            Box position/size modified - click Save to keep
                            changes
                          </p>
                        )}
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
                            Delete
                          </button>
                          <button
                            onClick={() => {
                              setSelectedFaceIndex(null);
                              setLabelInput("");
                              setTempDragBox(null);
                              setHasUnsavedChanges(false);
                            }}
                            className="px-3 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-500 transition-colors font-medium text-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tagged People Panel */}
                <div className="w-64 flex-shrink-0">
                  <div className="bg-gray-700 rounded-lg p-4 border border-gray-600">
                    <h3 className="text-white font-semibold text-lg mb-4">
                      Tagged People
                    </h3>
                    {Object.keys(faceData).filter((key) => faceData[key]?.label)
                      .length === 0 ? (
                      <p className="text-gray-400 text-sm italic">
                        No tagged people yet
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {Object.keys(faceData)
                          .filter((key) => faceData[key]?.label)
                          .map((key) => {
                            const index = parseInt(key);
                            const isHovered = hoveredFaceIndex === index;
                            return (
                              <li
                                key={key}
                                className={`px-3 py-2 rounded-md cursor-pointer transition-colors ${
                                  isHovered
                                    ? "bg-yellow-500/20 text-yellow-400"
                                    : "bg-gray-600 text-white hover:bg-gray-500"
                                }`}
                                onMouseEnter={() =>
                                  !isEditMode && setHoveredFaceIndex(index)
                                }
                                onMouseLeave={() =>
                                  !isEditMode && setHoveredFaceIndex(null)
                                }
                              >
                                {faceData[key].label}
                              </li>
                            );
                          })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons and Mode Toggle */}
              <div className="flex justify-between items-center">
                <div className="flex gap-4">
                  {isEditMode && (
                    <>
                      <button
                        onClick={handleDetectFaces}
                        disabled={isDetecting || !modelsLoaded}
                        className="cursor-pointer inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ width: 186 }}
                      >
                        {isDetecting ? "Detecting..." : "Auto Detect Faces"}
                      </button>
                      {detectedFaces.length > 0 && (
                        <button
                          onClick={handleClearBoxes}
                          className="cursor-pointer px-6 py-2 bg-red-600 text-white rounded-md hover:bg-red-500 transition-colors"
                        >
                          Delete All
                        </button>
                      )}
                    </>
                  )}
                  {!isEditMode && (
                    <button
                      onClick={handleClearImage}
                      className="cursor-pointer inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 focus:ring-offset-gray-800 transition-colors"
                    >
                      Upload Different Image
                    </button>
                  )}
                </div>

                {/* Mode Toggle */}
                <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden shadow-lg">
                  <button
                    onClick={() => setIsEditMode(false)}
                    className={`cursor-pointer px-6 py-3 text-base text-white font-medium transition-colors ${
                      !isEditMode
                        ? "bg-green-600"
                        : "bg-gray-900 hover:bg-gray-700"
                    }`}
                  >
                    View
                  </button>
                  <button
                    onClick={() => setIsEditMode(true)}
                    className={`cursor-pointer px-6 py-3 text-base text-white font-medium transition-colors ${
                      isEditMode
                        ? "bg-green-600"
                        : "bg-gray-900 hover:bg-gray-700"
                    }`}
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
  );
}

export default App
