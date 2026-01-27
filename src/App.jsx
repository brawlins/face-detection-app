import { useState } from 'react'
import './App.css'

function App() {
  const [uploadedImage, setUploadedImage] = useState(null)
  const [isEditMode, setIsEditMode] = useState(false)

  const handleImageUpload = (event) => {
    const file = event.target.files[0]
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setUploadedImage(e.target.result)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleClearImage = () => {
    setUploadedImage(null)
  }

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
              <div className="border-2 border-dashed border-gray-600 rounded-lg p-12 text-center hover:border-indigo-400 transition-colors">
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
              {/* Image Display */}
              <div className="relative">
                <img
                  src={uploadedImage}
                  alt="Uploaded"
                  className="w-full h-auto rounded-lg shadow-md"
                />
              </div>

              {/* Action Buttons and Mode Toggle */}
              <div className="flex justify-between items-center">
                <div className="flex gap-4">
                  {isEditMode && (
                    <button
                      className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-500 transition-colors"
                    >
                      Auto Detect Faces
                    </button>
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
