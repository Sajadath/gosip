function Empty({ message }: { message: string }) {
  return (
    <p className="border my-4 border-secondary  p-4 rounded-2xl text-secondary    shadow-[0_0_10px_2px,inset_0_0_6px_4px] shadow-secondary select-none w-full text-center bg-secondary/20">
      {message}
    </p>
  );
}

export default Empty;
