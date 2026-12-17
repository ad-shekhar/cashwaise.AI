import { useState } from "react";
import { toast } from "sonner";

const useFetch = (cb) => {
  const [data, setData] = useState(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fn = async (...args) => {
    setLoading(true);
    setError(null);

    try {
      const response = await cb(...args);
      if (response && response.success === false && response.error) {
        const err = new Error(response.error);
        setError(err);
        toast.error(response.error);
        setData(response);
        return response;
      }

      setData(response);
      setError(null);
      return response;
    } catch (err) {
      const normalized =
        err instanceof Error ? err : new Error("Something went wrong");
      setError(normalized);
      toast.error(normalized.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, fn, setData };
};

export default useFetch;
