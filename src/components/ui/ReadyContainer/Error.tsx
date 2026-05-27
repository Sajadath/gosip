function ErrorContainer({ errorMessage }: { errorMessage: string }) {
  return (
    <div className="border border-red-500 p-4 rounded-2xl text-red-500 shadow-[0_0_10px_2px_var(--tw-shadow-color),inset_0_0_6px_4px_var(--tw-shadow-color)] shadow-red-500 select-none w-full text-center bg-red-500/20">
      {errorMessage}
    </div>
  );
}

export default ErrorContainer;
