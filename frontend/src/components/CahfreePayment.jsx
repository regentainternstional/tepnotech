import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { load } from "@cashfreepayments/cashfree-js";
import axios from "axios";

const getApiUrl = () => {
  const apiUrl =
    import.meta.env.VITE_BACKEND_API ||
    import.meta.env.VITE_API_BASE_URL ||
    "https://regentainternational.in";

  return apiUrl;
};

export default function CahfreePayment() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    amount: "",
    name: "",
    phone: "",
    email: "",
  });
  const [autofillDataId, setAutofillDataId] = useState(null);
  const [errors, setErrors] = useState({
    amount: "",
    name: "",
    phone: "",
    email: "",
  });

  const [loading, setLoading] = useState(false);
  const [generalError, setGeneralError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const markAutofillProcessed = async (dataId) => {
    if (!dataId) {
      return;
    }

    await fetch(`${import.meta.env.VITE_BACKEND_API}/mark-data-processed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dataId }),
    });
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const cashfreeOrderId = urlParams.get("cashfree_order_id");
    const returnedDataId = urlParams.get("dataId");
    const urlAmount = urlParams.get("amount");
    const urlName = urlParams.get("name");
    const urlPhone = urlParams.get("phone");
    const urlEmail = urlParams.get("email");
    const autoSubmit = urlParams.get("auto") === "1";

    if (cashfreeOrderId) {
      let isCancelled = false;

      const verifyCashfreePayment = async () => {
        setLoading(true);
        setGeneralError("");
        setStatusMessage("Confirming your payment...");

        try {
          let paymentStatus = "initiated";

          for (let attempt = 0; attempt < 6; attempt += 1) {
            const res = await fetch(
              `${import.meta.env.VITE_BACKEND_API}/api/cashfree/payment-status/${cashfreeOrderId}`,
            );

            if (!res.ok) {
              throw new Error("Failed to fetch Cashfree payment status");
            }

            const data = await res.json();
            paymentStatus = String(data.status || "").toUpperCase();

            if (paymentStatus === "SUCCESS") {
              await markAutofillProcessed(returnedDataId);
              if (!isCancelled) {
                alert("Payment successful!");
                navigate("/", { replace: true });
              }
              return;
            }

            if (
              ["FAILED", "CANCELLED", "EXPIRED", "USER_DROPPED"].includes(
                paymentStatus,
              )
            ) {
              break;
            }

            await new Promise((resolve) => setTimeout(resolve, 2500));
          }

          if (!isCancelled) {
            setGeneralError(
              "We couldn't confirm the Cashfree payment yet. Please check again in a moment.",
            );
          }
        } catch (error) {
          console.error("Cashfree status check failed:", error);
          if (!isCancelled) {
            setGeneralError("Failed to confirm Cashfree payment status.");
          }
        } finally {
          if (!isCancelled) {
            setLoading(false);
            setStatusMessage("");
          }
        }
      };

      verifyCashfreePayment();

      return () => {
        isCancelled = true;
      };
    }

    if (urlName || urlPhone || urlEmail || urlAmount) {
      if (autoSubmit && urlAmount && urlName && urlPhone && urlEmail) {
        handlePaymentDirect({
          amount: urlAmount,
          name: urlName,
          phone: urlPhone,
          email: urlEmail,
        });
        return;
      }

      setFormData({
        amount: urlAmount || "",
        name: urlName || "",
        phone: urlPhone || "",
        email: urlEmail || "",
      });
      return;
    }

    const fetchAutofillData = async () => {
      try {
        const res = await fetch(`${getApiUrl()}/verify-autofill-code`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: "AUTOFILL2024" }),
        });

        const data = await res.json();

        if (data.success) {
          setFormData({
            amount: "",
            name: data.data.name,
            phone: data.data.phone,
            email: data.data.email,
          });

          setAutofillDataId(data.data.id);

          const params = new URLSearchParams({
            name: data.data.name,
            phone: data.data.phone,
            email: data.data.email,
          });

          window.history.replaceState(null, "", `?${params.toString()}`);
        }
      } catch (error) {
        console.error("Error fetching autofill data:", error);
      }
    };

    fetchAutofillData();
  }, [navigate]);

  const validateForm = () => {
    const newErrors = { amount: "", name: "", phone: "", email: "" };
    let isValid = true;

    if (!formData.amount) {
      newErrors.amount = "Amount is required.";
      isValid = false;
    } else if (
      isNaN(formData.amount) ||
      Number.parseFloat(formData.amount) <= 0
    ) {
      newErrors.amount = "Amount must be a positive number.";
      isValid = false;
    }

    if (!formData.name) {
      newErrors.name = "First Name is required.";
      isValid = false;
    } else if (!/^[a-zA-Z\s'-]+$/.test(formData.name)) {
      newErrors.name =
        "Name can only contain letters, spaces, hyphens, or apostrophes.";
      isValid = false;
    }

    if (!formData.phone) {
      newErrors.phone = "Phone number is required.";
      isValid = false;
    } else if (!/^\d{10}$/.test(formData.phone)) {
      newErrors.phone = "Phone number must be exactly 10 digits.";
      isValid = false;
    }

    if (!formData.email) {
      newErrors.email = "Email is required.";
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address.";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleCashfreePayment = async (paymentSessionId) => {
    const cashfree = await load({ mode: "production" });

    await cashfree.checkout({
      paymentSessionId,
      redirectTarget: "_self",
    });
  };

  const handlePaymentDirect = async (data) => {
    setGeneralError("");
    setLoading(true);

    try {
      const orderId = "order_" + Date.now();
      const apiUrl = getApiUrl();
      const response = await axios.post(
        `${apiUrl}/api/cashfree/create-payment-direct-cashfree`,
        {
          amount: Number.parseFloat(data.amount),
          name: data.name,
          email: data.email,
          phone: data.phone,
          order_id: orderId,
          returnPath: window.location.pathname,
          autofillDataId,
        },
      );

      const paymentSessionId = response?.data?.payment_session_id;

      if (!paymentSessionId) {
        throw new Error("No payment_session_id received");
      }

      await handleCashfreePayment(paymentSessionId);
    } catch (error) {
      console.error("Cashfree auto-payment error:", error);
      setGeneralError("Failed to initiate payment.");
      setLoading(false);
    }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    setGeneralError("");

    if (!validateForm()) return;

    setLoading(true);

    try {
      const orderId = "order_" + Date.now();
      const res = await fetch(
        `${import.meta.env.VITE_BACKEND_API}/api/cashfree/create-payment-direct-cashfree`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_id: orderId,
            amount: Number.parseFloat(formData.amount),
            name: formData.name,
            phone: formData.phone,
            email: formData.email,
            returnPath: window.location.pathname,
            autofillDataId,
          }),
        },
      );

      if (!res.ok) {
        throw new Error("Failed to create Cashfree order");
      }

      const data = await res.json();
      const { payment_session_id: paymentSessionId } = data;

      if (!paymentSessionId) {
        throw new Error("No payment_session_id received");
      }

      await handleCashfreePayment(paymentSessionId);
    } catch (error) {
      console.error("Cashfree error:", error);
      setGeneralError("Failed to initiate payment.");
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-lg shadow-lg w-full max-w-md text-center">
          <div className="flex justify-center mb-5">
            <svg
              className="animate-spin h-10 w-10 text-blue-600"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8H4z"
              />
            </svg>
          </div>
          <p className="text-gray-700 font-medium text-lg">
            {statusMessage || "Redirecting to payment..."}
          </p>
          <p className="text-gray-400 text-sm mt-1">
            Please do not close this window.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-md">
        <h2 className="text-xl font-semibold mb-6 text-black">
          Make a Payment
        </h2>

        {generalError && (
          <div
            className="mb-4 p-3 bg-red-100 text-red-700 rounded-md"
            role="alert"
            aria-live="assertive"
          >
            {generalError}
          </div>
        )}

        {statusMessage && (
          <div
            className="mb-4 p-3 bg-blue-50 text-blue-700 rounded-md"
            role="status"
            aria-live="polite"
          >
            {statusMessage}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="amount" className="block text-sm font-medium mb-1">
              Amount (Rs) *
            </label>
            <input
              type="number"
              id="amount"
              name="amount"
              value={formData.amount}
              onChange={handleChange}
              placeholder="Enter amount"
              className={`w-full border ${
                errors.amount ? "border-red-500" : "border-gray-300"
              } rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-blue-500`}
              required
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? "amount-error" : undefined}
            />
            {errors.amount && (
              <p id="amount-error" className="text-red-500 text-sm mt-1">
                {errors.amount}
              </p>
            )}
          </div>

          <button
            onClick={handlePayment}
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3 rounded-md font-semibold hover:bg-blue-700 transition disabled:bg-blue-400"
            aria-busy={loading}
          >
            {loading ? "Processing..." : "Pay Now"}
          </button>
        </div>
      </div>
    </div>
  );
}
