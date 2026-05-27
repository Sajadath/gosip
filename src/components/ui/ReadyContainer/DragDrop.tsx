function DragDrop() {
  return (
    <div className="absolute top-0 left-0 right-0 bottom-0 pointer-events-none flex items-center justify-center z-10 backdrop-blur-lg bg-blue-500/10">
      <div className="p-10 relative animate-pulse  pointer-events-none">
        <span className="bg-blue-500 absolute top-0 left-0 right-0 bottom-0 -z-1 rounded-3xl blur-xl  pointer-events-none"></span>
        <span className="absolute top-0  left-0 right-0 bottom-0 border-2 border-dashed rounded-2xl  pointer-events-none" />
        <div className="font-bold  pointer-events-none">
          Drop Your File Anywhere
        </div>
      </div>
    </div>
  );
}

export default DragDrop;
