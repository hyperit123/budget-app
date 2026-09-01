"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toggleSavingsAffordability } from "@/app/actions";

type SavingsAffordabilityProps = {
    accountId: number;
    balance: number;
    initiallyEnabled: boolean;
};

