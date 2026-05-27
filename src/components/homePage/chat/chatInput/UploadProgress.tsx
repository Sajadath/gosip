type UploadProgressProps = {
  isUploading: boolean;
  uploadProgress: number;
};

const UploadProgress = ({
  isUploading,
  uploadProgress,
}: UploadProgressProps) => {
  return (
    isUploading && (
      <>
        <div
          className="absolute rounded-2xl top-0 left-2 right-2 h-1 bg-primarry/10  
          
          "
        >
          <div
            className="h-full bg-primarry rounded-full transition-all duration-500 relative "
            style={{ width: `${Math.round(uploadProgress * 100)}%` }}
          >
            {/* percentage in number */}
            <div className="absolute border border-chat-text/10 shadow-black shadow-md bottom-3 right-0 translate-x-1/2 text-sm bg-pm-background p-2 rounded-2xl">
              <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-b-6 rotate-180 border-transparent border-b-pm-background" />
              <div className=" text-shadow-sm text-shadow-white">
                <span className="px-1">
                  {Math.floor(uploadProgress * 100 * 100) / 100}
                </span>
                <span>%</span>
              </div>
            </div>
            <div className="absolute top-0 right-0 bottom-0 left-0 overflow-hidden">
              <span className="absolute -top-20 -bottom-20 w-5 bg-[#36363663] -skew-6 blur-xl animateComeAndGo " />
            </div>
          </div>
        </div>
      </>
    )
  );
};

export default UploadProgress;
