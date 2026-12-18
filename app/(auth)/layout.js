const AuthLayout = ({ children }) => {
  return (
    <div className="flex min-h-screen items-center justify-center pt-24 pb-12 px-4">
      {children}
    </div>
  );
};

export default AuthLayout;
