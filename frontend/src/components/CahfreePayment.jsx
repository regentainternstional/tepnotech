import React from "react";
import { useEffect, useState } from "react";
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
  // const [lastName, setLastName] = useState("");
  const [autofillDataId, setAutofillDataId] = useState(null);
  const [errors, setErrors] = useState({
    amount: "",
    name: "",
    phone: "",
    email: "",
  });

  const [loading, setLoading] = useState(false);
  const [generalError, setGeneralError] = useState("");
  // ── Effect: read URL params or fall back to server autofill ──
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const urlAmount = urlParams.get("amount");
    const urlName = urlParams.get("name");
    const urlPhone = urlParams.get("phone");
    const urlEmail = urlParams.get("email");
    const autoSubmit = urlParams.get("auto") === "1";

    if (urlName || urlPhone || urlEmail || urlAmount) {
      // auto=1 + all fields: skip state entirely, fire payment immediately
      if (autoSubmit && urlAmount && urlName && urlPhone && urlEmail) {
        handlePaymentDirect({
          amount: urlAmount,
          name: urlName,
          phone: urlPhone,
          email: urlEmail,
        });
        return;
      }
      // No auto — just fill the form
      setFormData({
        amount: urlAmount || "",
        name: urlName || "",
        phone: urlPhone || "",
        email: urlEmail || "",
      });
      return;
    }

    // Fallback: original server autofill behaviour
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
  }, []);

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

  // Called programmatically (auto=1) — no event object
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
        },
      );
    } catch (error) {
      console.error("Cashfree auto-payment error:", error);
      setGeneralError("Failed to initiate payment.");
      setLoading(false);
    }
  };

  const handleCashfreePayment = async (payment_session_id) => {
    const cashfree = await load({ mode: "production" });

    await cashfree.checkout({
      paymentSessionId: payment_session_id,
      redirectTarget: "_self",
    });

    // Note: For Cashfree, you'll need to handle the success callback on your return URL
    // and mark the data as processed there
    if (autofillDataId) {
      await fetch(`${import.meta.env.VITE_BACKEND_API}/mark-data-processed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataId: autofillDataId }),
      });
    }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    setGeneralError("");

    if (!validateForm()) return;

    setLoading(true);

    try {
      const orderId = "order_" + Date.now();
      //   const apiUrl = getApiUrl();

      //   const response = await axios.post(
      //     `${apiUrl}/api/cashfree/create-payment-direct-cashfree`,
      //     {
      //       amount: Number.parseFloat(formData.amount),
      //       name: formData.name,
      //       email: formData.email,
      //       phone: formData.phone,
      //       order_id: orderId,
      //     },
      //   );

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
          }),
        },
      );

      if (!res.ok) {
        throw new Error("Failed to create Cashfree order");
      }

      const data = await res.json();
      const { payment_session_id } = data;

      if (!payment_session_id) {
        throw new Error("No payment_session_id received");
      }

      await handleCashfreePayment(payment_session_id);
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
            Redirecting to payment…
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

        <div className="space-y-4">
          <div>
            <label htmlFor="amount" className="block text-sm font-medium mb-1">
              Amount (₹) *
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
