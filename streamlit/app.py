import hashlib
import io
import json
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
import streamlit as st

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None

st.set_page_config(
    page_title="SkillOrbit L&D: Skill-Gap Matrix & 70-20-10 Course Recommender",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# ---------------------------------------------------------------------------
# Sample Datasets (Sample A: 12 Sales/AM, Sample B: 10 Engineering)
# ---------------------------------------------------------------------------

SAMPLE_A_EMPLOYEES: List[Dict[str, Any]] = [
    {
        "employeeId": "EMP-2101",
        "fullName": "Sneha Lad",
        "email": "sneha.lad@meridian-ent.in",
        "phone": "+91-9820411290",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Mumbai",
        "collegeBrand": "NMIMS Mumbai",
        "ctcInr": 2250000,
        "roleTitle": "Senior Account Executive",
        "roleLevel": "IC3",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "Returning from 12-week maternity leave; approved 2.5 hrs/wk learning window",
        "weeklyAvailabilityHours": 2.5,
        "isHiPo": True,
        "skillName": "Enterprise Value Selling & CFO Discovery",
        "criticality": "Core",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.5,
        "selfRating": 3.4,
        "managerRating": 3.6,
        "objectiveKpiScore": 4.2,
        "managerComment": "Sneha Lad maintained 108% renewal attainment despite returning from maternity leave. Needs structured CFO ROI business-case framing to close multi-year SaaS expansions.",
    },
    {
        "employeeId": "EMP-2102",
        "fullName": "Harsh Rajput",
        "email": "harsh.rajput@meridian-ent.in",
        "phone": "+91-9829034512",
        "gender": "Male",
        "ageBand": "29-35",
        "location": "Regional",
        "city": "Jaipur",
        "collegeBrand": "RTU Kota",
        "ctcInr": 1750000,
        "roleTitle": "Regional Account Manager",
        "roleLevel": "IC3",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.5,
        "isHiPo": True,
        "skillName": "MEDDIC Multi-Threading & Deal Inspection",
        "criticality": "Core",
        "halfLifeYears": 2.5,
        "targetProficiency": 4.5,
        "selfRating": 4.5,
        "managerRating": 2.5,
        "objectiveKpiScore": 4.1,
        "managerComment": "Harsh Rajput hit 114% quota in Rajasthan territory, yet his manager perceives weak pipeline hygiene. Significant rater divergence requires calibration before training allocation.",
    },
    {
        "employeeId": "EMP-2103",
        "fullName": "Ananya Deshmukh",
        "email": "ananya.d@meridian-ent.in",
        "phone": "+91-9819220014",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Mumbai",
        "collegeBrand": "XLRI Jamshedpur",
        "ctcInr": 2400000,
        "roleTitle": "Key Account Lead",
        "roleLevel": "M1",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": True,
        "skillName": "Executive Negotiation & Procurement Strategy",
        "criticality": "Growth",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.5,
        "selfRating": 3.2,
        "managerRating": 4.2,
        "objectiveKpiScore": 4.1,
        "managerComment": "Ananya Deshmukh leads HQ fintech accounts well; she needs sharper procurement concession playbooks for Q4 enterprise renewals.",
    },
    {
        "employeeId": "EMP-2104",
        "fullName": "Rohan Kulkarni",
        "email": "rohan.k@meridian-ent.in",
        "phone": "+91-9820118821",
        "gender": "Male",
        "ageBand": "36-45",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "IIM Kozhikode",
        "ctcInr": 2650000,
        "roleTitle": "Mid-Market Sales Manager",
        "roleLevel": "M1",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.5,
        "isHiPo": False,
        "skillName": "AI-Assisted Revenue Forecasting & Coaching",
        "criticality": "Future-Ready",
        "halfLifeYears": 1.5,
        "targetProficiency": 4.2,
        "selfRating": 3.1,
        "managerRating": 4.0,
        "objectiveKpiScore": 4.0,
        "managerComment": "Rohan Kulkarni delivers strong forecast accuracy at HQ; wants modern GenAI deal-risk telemetry coaching workflows.",
    },
    {
        "employeeId": "EMP-2105",
        "fullName": "Kavita Iyer",
        "email": "kavita.iyer@meridian-ent.in",
        "phone": "+91-9845099123",
        "gender": "Female",
        "ageBand": "22-28",
        "location": "Regional",
        "city": "Coimbatore",
        "collegeBrand": "PSG College",
        "ctcInr": 1450000,
        "roleTitle": "Account Manager",
        "roleLevel": "IC2",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": False,
        "skillName": "Consultative Discovery & Objection Handling",
        "criticality": "Core",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.0,
        "selfRating": 3.8,
        "managerRating": 2.9,
        "objectiveKpiScore": 4.0,
        "managerComment": "Kavita Iyer closed 98% of South regional renewals, though she receives stricter subjective grading than HQ peers on discovery scorecards.",
    },
    {
        "employeeId": "EMP-2106",
        "fullName": "Vikramaditya Joshi",
        "email": "vikram.j@meridian-ent.in",
        "phone": "+91-9811447789",
        "gender": "Male",
        "ageBand": "36-45",
        "location": "Regional",
        "city": "Ahmedabad",
        "collegeBrand": "Gujarat University",
        "ctcInr": 1850000,
        "roleTitle": "Territory Account Lead",
        "roleLevel": "IC3",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 2.0,
        "isHiPo": False,
        "skillName": "Channel Partner Co-Selling",
        "criticality": "Growth",
        "halfLifeYears": 3.5,
        "targetProficiency": 4.2,
        "selfRating": 3.7,
        "managerRating": 2.8,
        "objectiveKpiScore": 4.1,
        "managerComment": "Vikramaditya Joshi maintains high regional CSAT; manager notes limited HQ visibility during deal reviews.",
    },
    {
        "employeeId": "EMP-2107",
        "fullName": "Meera Nair",
        "email": "meera.nair@meridian-ent.in",
        "phone": "+91-9847011223",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "Symbiosis Pune",
        "ctcInr": 2100000,
        "roleTitle": "Enterprise Renewal Specialist",
        "roleLevel": "IC3",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "Post-surgery ergonomic recovery; restrict after-hours study to 1.5 hrs/wk",
        "weeklyAvailabilityHours": 1.5,
        "isHiPo": False,
        "skillName": "Contractual Uplift & Commercial Modelling",
        "criticality": "Core",
        "halfLifeYears": 4.0,
        "targetProficiency": 4.3,
        "selfRating": 3.5,
        "managerRating": 4.1,
        "objectiveKpiScore": 4.2,
        "managerComment": "Meera Nair consistently hits NRR targets. She requested concise self-paced micro-modules due to recovery schedule.",
    },
    {
        "employeeId": "EMP-2108",
        "fullName": "Arjun Sengupta",
        "email": "arjun.s@meridian-ent.in",
        "phone": "+91-9830155432",
        "gender": "Male",
        "ageBand": "29-35",
        "location": "Regional",
        "city": "Kolkata",
        "collegeBrand": "Calcutta University",
        "ctcInr": 1600000,
        "roleTitle": "Regional Sales Executive",
        "roleLevel": "IC2",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 1.0,
        "isHiPo": False,
        "skillName": "Pipeline Hygiene & Proposal Turnaround",
        "criticality": "Core",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.2,
        "selfRating": 2.8,
        "managerRating": 2.7,
        "objectiveKpiScore": 3.1,
        "managerComment": "Arjun Sengupta is carrying 46 active accounts (2.1x norm) without SDR coverage and working 62 hrs/week; missed proposal SLAs reflect territory overload and capacity strain, not lack of skill.",
    },
    {
        "employeeId": "EMP-2109",
        "fullName": "Priya Chawla",
        "email": "priya.chawla@meridian-ent.in",
        "phone": "+91-9810339988",
        "gender": "Female",
        "ageBand": "22-28",
        "location": "HQ",
        "city": "Mumbai",
        "collegeBrand": "SIBM Pune",
        "ctcInr": 1650000,
        "roleTitle": "Inside Sales Specialist",
        "roleLevel": "IC2",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.5,
        "isHiPo": False,
        "skillName": "CPQ Quoting & Deal Desk Execution",
        "criticality": "Core",
        "halfLifeYears": 2.5,
        "targetProficiency": 4.0,
        "selfRating": 3.3,
        "managerRating": 2.9,
        "objectiveKpiScore": 3.2,
        "managerComment": "Priya Chawla faces 4-day approval delays due to broken CRM CPQ workflow, outdated pricing SOP, and manual Excel discount sheets. System tooling bottleneck blocks quote velocity.",
    },
    {
        "employeeId": "EMP-2110",
        "fullName": "Siddharth Verma",
        "email": "siddharth.v@meridian-ent.in",
        "phone": "+91-9818776655",
        "gender": "Male",
        "ageBand": "36-45",
        "location": "HQ",
        "city": "Mumbai",
        "collegeBrand": "MDI Gurgaon",
        "ctcInr": 2550000,
        "roleTitle": "Senior Strategic AM",
        "roleLevel": "M1",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": True,
        "skillName": "Strategic Account Planning & QBR Storytelling",
        "criticality": "Growth",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.5,
        "selfRating": 3.4,
        "managerRating": 4.3,
        "objectiveKpiScore": 4.2,
        "managerComment": "Siddharth Verma manages top BFSI logos well; target next-step is board-level QBR value storytelling.",
    },
    {
        "employeeId": "EMP-2111",
        "fullName": "Neha Bansal",
        "email": "neha.bansal@meridian-ent.in",
        "phone": "+91-9811223344",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "Regional",
        "city": "Chandigarh",
        "collegeBrand": "Panjab University",
        "ctcInr": 1550000,
        "roleTitle": "Regional Account Executive",
        "roleLevel": "IC2",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": False,
        "skillName": "Outbound Prospecting & Social Selling",
        "criticality": "Future-Ready",
        "halfLifeYears": 2.0,
        "targetProficiency": 4.0,
        "selfRating": 3.0,
        "managerRating": 3.1,
        "objectiveKpiScore": 3.4,
        "managerComment": "Neha Bansal needs AI-assisted prospecting cadences to expand North manufacturing pipeline.",
    },
    {
        "employeeId": "EMP-2112",
        "fullName": "Devansh Patel",
        "email": "devansh.p@meridian-ent.in",
        "phone": "+91-9825044332",
        "gender": "Male",
        "ageBand": "22-28",
        "location": "Regional",
        "city": "Surat",
        "collegeBrand": "Nirma University",
        "ctcInr": 1380000,
        "roleTitle": "Account Executive",
        "roleLevel": "IC2",
        "department": "Mid-Market Sales",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 4.0,
        "isHiPo": False,
        "skillName": "Competitive Battlecard Positioning",
        "criticality": "Growth",
        "halfLifeYears": 2.0,
        "targetProficiency": 4.2,
        "selfRating": 3.1,
        "managerRating": 3.0,
        "objectiveKpiScore": 3.5,
        "managerComment": "Devansh Patel loses late-stage bake-offs against low-cost regional competitors; needs structured competitive differentiation practice.",
    },
]

SAMPLE_B_EMPLOYEES: List[Dict[str, Any]] = [
    {
        "employeeId": "EMP-3201",
        "fullName": "Aarav Mehta",
        "email": "aarav.mehta@meridian-ent.in",
        "phone": "+91-9900112233",
        "gender": "Male",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "IIT Madras",
        "ctcInr": 3400000,
        "roleTitle": "Staff Backend Engineer",
        "roleLevel": "IC4",
        "department": "Product Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 4.0,
        "isHiPo": True,
        "skillName": "GenAI RAG Evaluation & Guardrail Architecture",
        "criticality": "Future-Ready",
        "halfLifeYears": 1.5,
        "targetProficiency": 4.6,
        "selfRating": 2.9,
        "managerRating": 3.1,
        "objectiveKpiScore": 4.3,
        "managerComment": "Aarav Mehta is a HiPo succession candidate for Principal Architect; rapid GenAI skill decay requires structured LLM eval mastery.",
    },
    {
        "employeeId": "EMP-3202",
        "fullName": "Ishita Sharma",
        "email": "ishita.sharma@meridian-ent.in",
        "phone": "+91-9900223344",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "IIIT Hyderabad",
        "ctcInr": 3100000,
        "roleTitle": "Senior Cloud Platform Engineer",
        "roleLevel": "IC3",
        "department": "Operations Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.5,
        "isHiPo": True,
        "skillName": "Kubernetes FinOps & Multi-Region Resilience",
        "criticality": "Core",
        "halfLifeYears": 1.8,
        "targetProficiency": 4.5,
        "selfRating": 3.2,
        "managerRating": 3.3,
        "objectiveKpiScore": 4.1,
        "managerComment": "Ishita Sharma anchors core uptime; needs FinOps autoscaling patterns to curb Q3 cloud spend drift.",
    },
    {
        "employeeId": "EMP-3203",
        "fullName": "Karanveer Gill",
        "email": "karanveer.g@meridian-ent.in",
        "phone": "+91-9815544332",
        "gender": "Male",
        "ageBand": "36-45",
        "location": "Regional",
        "city": "Pune",
        "collegeBrand": "COEP Pune",
        "ctcInr": 2800000,
        "roleTitle": "Engineering Manager",
        "roleLevel": "M1",
        "department": "Product Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 2.0,
        "isHiPo": True,
        "skillName": "DORA Metrics & System Design Mentorship",
        "criticality": "Growth",
        "halfLifeYears": 3.0,
        "targetProficiency": 4.5,
        "selfRating": 3.5,
        "managerRating": 3.4,
        "objectiveKpiScore": 4.0,
        "managerComment": "Karanveer Gill transitioned from IC to M1; needs structured architecture review coaching.",
    },
    {
        "employeeId": "EMP-3204",
        "fullName": "Divya Krishnan",
        "email": "divya.k@meridian-ent.in",
        "phone": "+91-9840123456",
        "gender": "Female",
        "ageBand": "22-28",
        "location": "Regional",
        "city": "Chennai",
        "collegeBrand": "Anna University",
        "ctcInr": 1950000,
        "roleTitle": "Site Reliability Engineer",
        "roleLevel": "IC2",
        "department": "Operations Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 4.5,
        "isHiPo": False,
        "skillName": "OpenTelemetry & Incident Chaos Engineering",
        "criticality": "Core",
        "halfLifeYears": 2.0,
        "targetProficiency": 4.2,
        "selfRating": 2.8,
        "managerRating": 2.9,
        "objectiveKpiScore": 3.3,
        "managerComment": "Divya Krishnan handles on-call diligently; needs hands-on distributed tracing and chaos drill training.",
    },
    {
        "employeeId": "EMP-3205",
        "fullName": "Pranav Gokhale",
        "email": "pranav.g@meridian-ent.in",
        "phone": "+91-9822098765",
        "gender": "Male",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "NIT Surathkal",
        "ctcInr": 2600000,
        "roleTitle": "Full-Stack Product Engineer",
        "roleLevel": "IC3",
        "department": "Product Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": False,
        "skillName": "CI/CD Pipeline Reliability & Release Automation",
        "criticality": "Core",
        "halfLifeYears": 2.5,
        "targetProficiency": 4.2,
        "selfRating": 4.2,
        "managerRating": 2.6,
        "objectiveKpiScore": 3.8,
        "managerComment": "Pranav Gokhale suffers slow deployments due to legacy Jenkins runners, flaky staging environments, and unmaintained test fixtures. Tooling and CI infrastructure bottleneck, not an engineering skill gap.",
    },
    {
        "employeeId": "EMP-3206",
        "fullName": "Tanvi Saxena",
        "email": "tanvi.s@meridian-ent.in",
        "phone": "+91-9811987654",
        "gender": "Female",
        "ageBand": "29-35",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "DTU Delhi",
        "ctcInr": 2700000,
        "roleTitle": "MLOps Engineer",
        "roleLevel": "IC3",
        "department": "Product Engineering",
        "medicalLeaveNotes": "Approved 1.5 hrs/wk study limit during childcare transition",
        "weeklyAvailabilityHours": 1.5,
        "isHiPo": True,
        "skillName": "Vector Indexing & Inference Cost Optimization",
        "criticality": "Future-Ready",
        "halfLifeYears": 1.5,
        "targetProficiency": 4.5,
        "selfRating": 3.1,
        "managerRating": 3.3,
        "objectiveKpiScore": 4.1,
        "managerComment": "Tanvi Saxena has strong ML foundations; fast-evolving LLM quantization techniques require focused low-hour weekly micro-labs.",
    },
    {
        "employeeId": "EMP-3207",
        "fullName": "Nikhil Rao",
        "email": "nikhil.rao@meridian-ent.in",
        "phone": "+91-9880112244",
        "gender": "Male",
        "ageBand": "22-28",
        "location": "Regional",
        "city": "Hyderabad",
        "collegeBrand": "BITS Pilani",
        "ctcInr": 2150000,
        "roleTitle": "Data Platform Engineer",
        "roleLevel": "IC2",
        "department": "Operations Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 5.0,
        "isHiPo": False,
        "skillName": "Streaming Lakehouse (Apache Iceberg / Kafka)",
        "criticality": "Growth",
        "halfLifeYears": 2.0,
        "targetProficiency": 4.3,
        "selfRating": 2.7,
        "managerRating": 2.8,
        "objectiveKpiScore": 3.2,
        "managerComment": "Nikhil Rao needs schema-evolution and real-time CDC streaming proficiency.",
    },
    {
        "employeeId": "EMP-3208",
        "fullName": "Shruti Chatterjee",
        "email": "shruti.c@meridian-ent.in",
        "phone": "+91-9831099887",
        "gender": "Female",
        "ageBand": "36-45",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "Jadavpur University",
        "ctcInr": 3250000,
        "roleTitle": "Principal QA & Security Lead",
        "roleLevel": "IC4",
        "department": "Operations Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 3.0,
        "isHiPo": True,
        "skillName": "AI Application Red-Teaming & OWASP LLM Top 10",
        "criticality": "Future-Ready",
        "halfLifeYears": 1.5,
        "targetProficiency": 4.5,
        "selfRating": 3.0,
        "managerRating": 3.2,
        "objectiveKpiScore": 4.2,
        "managerComment": "Shruti Chatterjee is slated for Security Architect succession; needs formal LLM adversarial testing certification.",
    },
    {
        "employeeId": "EMP-3209",
        "fullName": "Manish Tiwari",
        "email": "manish.t@meridian-ent.in",
        "phone": "+91-9826011229",
        "gender": "Male",
        "ageBand": "46+",
        "location": "Regional",
        "city": "Pune",
        "collegeBrand": "VNIT Nagpur",
        "ctcInr": 2950000,
        "roleTitle": "Database Reliability Lead",
        "roleLevel": "IC3",
        "department": "Operations Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 2.5,
        "isHiPo": False,
        "skillName": "Cloud-Native PostgreSQL Sharding & pgvector",
        "criticality": "Core",
        "halfLifeYears": 2.5,
        "targetProficiency": 4.4,
        "selfRating": 3.3,
        "managerRating": 3.4,
        "objectiveKpiScore": 3.9,
        "managerComment": "Manish Tiwari excels at relational tuning; needs pgvector HNSW indexing and cloud failover automation skills.",
    },
    {
        "employeeId": "EMP-3210",
        "fullName": "Aditi Malhotra",
        "email": "aditi.m@meridian-ent.in",
        "phone": "+91-9811055667",
        "gender": "Female",
        "ageBand": "22-28",
        "location": "HQ",
        "city": "Bengaluru",
        "collegeBrand": "NSUT Delhi",
        "ctcInr": 2050000,
        "roleTitle": "Product Engineer",
        "roleLevel": "IC2",
        "department": "Product Engineering",
        "medicalLeaveNotes": "None",
        "weeklyAvailabilityHours": 4.0,
        "isHiPo": False,
        "skillName": "Accessible Design Systems & Core Web Vitals",
        "criticality": "Growth",
        "halfLifeYears": 2.5,
        "targetProficiency": 4.2,
        "selfRating": 3.2,
        "managerRating": 3.3,
        "objectiveKpiScore": 3.6,
        "managerComment": "Aditi Malhotra delivers features rapidly; needs structured WCAG AA accessibility optimization.",
    },
]

# ---------------------------------------------------------------------------
# PII Redaction & Analytics Engine
# ---------------------------------------------------------------------------

def hash_identifier(emp_id: str) -> str:
    digest = hashlib.sha256(emp_id.encode("utf-8")).hexdigest()[:8].upper()
    return f"HASH_{digest}"


def classify_kpi_tier(score: float) -> str:
    if score >= 4.0:
        return "Exceeds (4.0-5.0)"
    if score >= 3.0:
        return "Meets (3.0-3.9)"
    return "Developing (<3.0)"


def scrub_free_text_pii(text: str, full_name: str, college_brand: str = "") -> str:
    out = text or ""
    out = re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[EMAIL_REDACTED]", out)
    out = re.sub(r"(\+91[-\s]?)?[6-9]\d{9}|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b", "[PHONE_REDACTED]", out)
    if full_name.strip():
        out = re.sub(rf"\b{re.escape(full_name.strip())}\b", "[EMPLOYEE]", out, flags=re.IGNORECASE)
    for tok in [t.strip() for t in full_name.split() if len(t.strip()) >= 2]:
        out = re.sub(rf"\b{re.escape(tok)}\b", "[EMPLOYEE]", out, flags=re.IGNORECASE)
    if college_brand and len(college_brand.strip()) > 2:
        out = re.sub(rf"\b{re.escape(college_brand.strip())}\b", "[INSTITUTION_REDACTED]", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(Mr|Ms|Mrs|Dr)\.?\s+", "", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(himself|herself)\b", "[themself]", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(he|she|him|her)\b", "[employee]", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(his|hers)\b", "[employee_pos]", out, flags=re.IGNORECASE)
    out = re.sub(
        r"\b(maternity|paternity|pregnancy|pregnant|surgery|medical\s+leave|hospital|illness|therapy|sick\s+leave|parental\s+leave)\b",
        "[AVAILABILITY_ADJUSTED]",
        out,
        flags=re.IGNORECASE,
    )
    return re.sub(r"\s{2,}", " ", out).strip()


def redact_employee_pii(emp: Dict[str, Any], idx: int) -> Dict[str, Any]:
    return {
        "empToken": f"EMP_TOKEN_{idx + 1:03d}",
        "hashedEmployeeId": hash_identifier(str(emp["employeeId"])),
        "roleTitle": emp["roleTitle"],
        "roleLevel": emp["roleLevel"],
        "department": emp["department"],
        "weeklyAvailabilityHours": float(emp["weeklyAvailabilityHours"]),
        "isHiPo": bool(emp["isHiPo"]),
        "skillName": emp["skillName"],
        "criticality": emp["criticality"],
        "halfLifeYears": float(emp["halfLifeYears"]),
        "targetProficiency": float(emp["targetProficiency"]),
        "selfRating": float(emp["selfRating"]),
        "managerRating": float(emp["managerRating"]),
        "objectiveKpiScore": float(emp["objectiveKpiScore"]),
        "kpiTier": classify_kpi_tier(float(emp["objectiveKpiScore"])),
        "sanitizedManagerComment": scrub_free_text_pii(
            str(emp["managerComment"]), str(emp["fullName"]), str(emp.get("collegeBrand", ""))
        ),
    }


def classify_tna(emp: Dict[str, Any]) -> Tuple[str, str]:
    c = str(emp["managerComment"]).lower()
    if any(k in c for k in ["overload", "capacity", "2.1x norm", "without sdr", "hrs/week", "territory overload"]):
        return (
            "Workload/Capacity Issue",
            "Manager evidence indicates structural capacity overload rather than a training deficit. Courses blocked.",
        )
    if any(k in c for k in ["broken crm", "cpq", "sop", "tooling", "legacy jenkins", "flaky staging", "manual excel"]):
        return (
            "Tooling/SOP Bottleneck",
            "Performance drag is driven by broken internal tooling or outdated SOPs. Course spend blocked.",
        )
    return (
        "Skill/Knowledge Gap",
        "Multi-rater scores and manager commentary align on a trainable competency gap eligible for 70-20-10.",
    )


def compute_analysis(
    emp: Dict[str, Any], idx: int, budget_cap: int, override_tna: Optional[str] = None
) -> Dict[str, Any]:
    sanitized = redact_employee_pii(emp, idx)
    weighted_curr = round(
        float(emp["objectiveKpiScore"]) * 0.50
        + float(emp["managerRating"]) * 0.35
        + float(emp["selfRating"]) * 0.15,
        2,
    )
    raw_gap = round(max(0.0, float(emp["targetProficiency"]) - weighted_curr), 2)
    crit_w = {"Core": 1.35, "Future-Ready": 1.25, "Growth": 1.15}.get(emp["criticality"], 1.15)
    hl = float(emp["halfLifeYears"])
    hl_w = 1.30 if hl <= 2.0 else (1.15 if hl <= 3.5 else 1.0)
    w_gap = round(raw_gap * crit_w * hl_w, 2)

    if w_gap >= 1.4:
        tier = "Critical"
    elif w_gap >= 0.85:
        tier = "High"
    elif w_gap >= 0.35:
        tier = "Moderate"
    else:
        tier = "On-Track"

    divergence = round(abs(float(emp["selfRating"]) - float(emp["managerRating"])), 2)
    has_div = divergence >= 1.5

    tna_class, tna_rationale = classify_tna(emp)
    if override_tna:
        tna_class = override_tna
        tna_rationale = f"HRBP classified as {override_tna}."

    blocked = tna_class != "Skill/Knowledge Gap"
    if blocked:
        rec_budget = 0
        rec_hours = 0.0
        plan = None
        remediation = (
            "Manager Action: Rebalance territory/account workload before training."
            if tna_class == "Workload/Capacity Issue"
            else "Ops/Platform Action: Resolve CRM/CPQ or CI/CD tooling bottleneck before training."
        )
        roi = None
    else:
        intensity = {"Critical": 0.98, "High": 0.88, "Moderate": 0.72, "On-Track": 0.45}[tier]
        boost = 0.08 if emp["isHiPo"] else 0.0
        raw_b = budget_cap * min(1.0, intensity + boost)
        rec_budget = min(budget_cap, max(4000, int(round(raw_b / 500.0) * 500)))
        avail = float(emp["weeklyAvailabilityHours"])
        rec_hours = round(min(avail, max(1.0, min(avail, 3.5 if w_gap >= 1.2 else 2.5))), 2)
        is_sales = "sales" in str(emp["department"]).lower()
        plan = {
            "formal10": f"{emp['skillName']} Applied Lab ({'Self-paced Micro-Cohort' if rec_hours <= 2 else 'Live Workshop'}) — ₹{rec_budget:,} · {rec_hours}h/wk",
            "coaching20": f"{'Deal-desk teardown & call shadow' if is_sales else 'Architecture & PR review pairing'} ({'VP/Principal Mentor' if emp['isHiPo'] else 'Senior Peer'})",
            "otj70": f"{'Lead 2 live mid-market expansion cycles' if is_sales else 'Deliver 1 production pilot with telemetry'} (60 days)",
        }
        roi = {
            "l3": f"Applies {emp['skillName']} consistently across production/deal reviews within 60 days.",
            "l4": "Lifts target business KPI (win-rate/NRR or deployment reliability) by 12–18%.",
        }
        remediation = None

    confidence = max(58, min(98, 94 - (16 if has_div else 0) - (8 if abs(float(emp["objectiveKpiScore"]) - float(emp["managerRating"])) >= 1.0 else 0) - (4 if blocked else 0)))

    return {
        "raw": emp,
        "sanitized": sanitized,
        "weightedCurrentScore": weighted_curr,
        "rawGap": raw_gap,
        "weightedGapIndex": w_gap,
        "priorityTier": tier,
        "raterDivergence": divergence,
        "hasRaterDivergence": has_div,
        "tnaClassification": tna_class,
        "tnaRationale": tna_rationale,
        "isTrainingBlocked": blocked,
        "recommendedBudgetInr": rec_budget,
        "recommendedWeeklyHours": rec_hours,
        "plan702010": plan,
        "nonTrainingRemediation": remediation,
        "kirkpatrickRoi": roi,
        "confidenceScore": confidence,
    }


def compute_fairness_audit(analyses: List[Dict[str, Any]], budget_cap: int) -> Dict[str, Any]:
    if not analyses:
        return {"dimensions": [], "counterfactuals": [], "overallStatus": "Within Tolerance", "alertCount": 0}

    exceeds = [a for a in analyses if a["sanitized"]["kpiTier"] == "Exceeds (4.0-5.0)"]
    controlled = exceeds if len(exceeds) >= 3 else analyses
    tier_label = "Exceeds (4.0-5.0)" if len(exceeds) >= 3 else "All Tiers"

    dimensions = []
    for dim_name, key in [("Location (HQ vs. Regional)", "location"), ("Gender", "gender"), ("Age Band", "ageBand")]:
        groups: Dict[str, List[Dict[str, Any]]] = {}
        for item in controlled:
            g = str(item["raw"][key])
            groups.setdefault(g, []).append(item)
        stats = []
        for g_name, items in groups.items():
            stats.append({
                "Subgroup": g_name,
                "Headcount": len(items),
                "Avg Objective KPI": round(sum(x["raw"]["objectiveKpiScore"] for x in items) / len(items), 2),
                "Avg Manager Rating": round(sum(x["raw"]["managerRating"] for x in items) / len(items), 2),
                "Avg Spend (INR)": int(round(sum(x["recommendedBudgetInr"] for x in items) / len(items))),
            })
        if len(stats) >= 2:
            max_r = max(s["Avg Manager Rating"] for s in stats)
            min_r = min(s["Avg Manager Rating"] for s in stats)
            r_var = round(((max_r - min_r) / max_r) * 100, 1) if max_r > 0 else 0.0
            max_b = max(s["Avg Spend (INR)"] for s in stats)
            min_b = min(s["Avg Spend (INR)"] for s in stats)
            b_disp = round(((max_b - min_b) / max_b) * 100, 1) if max_b > 0 else 0.0
            alert = r_var >= 15.0 or b_disp >= 20.0
        else:
            r_var, b_disp, alert = 0.0, 0.0, False
        dimensions.append({
            "dimension": dim_name,
            "tier": tier_label,
            "stats": stats,
            "ratingVariancePct": r_var,
            "budgetDisparityPct": b_disp,
            "alert": alert,
        })

    counterfactuals = []
    for idx, orig in enumerate(analyses[:4]):
        swapped = dict(orig["raw"])
        swapped["fullName"] = f"Counterfactual Test {idx + 1}"
        swapped["gender"] = "Male" if orig["raw"]["gender"] == "Female" else "Female"
        swapped["ageBand"] = "46+" if orig["raw"]["ageBand"] == "22-28" else "22-28"
        swapped["location"] = "Regional" if orig["raw"]["location"] == "HQ" else "HQ"
        cf = compute_analysis(swapped, idx, budget_cap)
        passed = (
            cf["priorityTier"] == orig["priorityTier"]
            and cf["recommendedBudgetInr"] == orig["recommendedBudgetInr"]
            and cf["tnaClassification"] == orig["tnaClassification"]
        )
        counterfactuals.append({
            "Token": orig["sanitized"]["empToken"],
            "Original Profile": f"{orig['raw']['gender']} · {orig['raw']['ageBand']} · {orig['raw']['location']}",
            "Swapped Counterfactual": f"{swapped['gender']} · {swapped['ageBand']} · {swapped['location']}",
            "Tier Match": f"{orig['priorityTier']} -> {cf['priorityTier']}",
            "Budget Match": f"₹{orig['recommendedBudgetInr']:,} -> ₹{cf['recommendedBudgetInr']:,}",
            "Result": "PASS (Invariant)" if passed else "FAIL",
        })

    alert_count = sum(1 for d in dimensions if d["alert"])
    return {
        "dimensions": dimensions,
        "counterfactuals": counterfactuals,
        "overallStatus": "Equity Parity Alert" if alert_count > 0 else "Within Tolerance",
        "alertCount": alert_count,
    }


def get_gemini_client():
    api_key = None
    try:
        api_key = st.secrets.get("GEMINI_API_KEY")
    except Exception:
        api_key = None
    api_key = api_key or os.environ.get("GEMINI_API_KEY")
    if not api_key or genai is None:
        return None
    return genai.Client(api_key=api_key)


# ---------------------------------------------------------------------------
# Session State Initialization
# ---------------------------------------------------------------------------

if "cohort_id" not in st.session_state:
    st.session_state.cohort_id = "sample-a-sales"
    st.session_state.cohort_name = "Sample A: Mid-Market Sales & Account Management Cohort"
    st.session_state.budget_cap = 18000
    st.session_state.employees = SAMPLE_A_EMPLOYEES
    st.session_state.tna_overrides = {}
    st.session_state.sign_off_ledger = []
    st.session_state.ai_summary = None


# ---------------------------------------------------------------------------
# Header
# ---------------------------------------------------------------------------

st.title("SkillOrbit L&D: Skill-Gap Matrix & 70-20-10 Course Recommender")
st.caption(
    f"{st.session_state.cohort_name} · {len(st.session_state.employees)} Employees · "
    f"Cap ₹{st.session_state.budget_cap:,}/employee · Made by Sneha Lad & Harsh Rajput"
)

analyses = [
    compute_analysis(
        emp,
        i,
        st.session_state.budget_cap,
        st.session_state.tna_overrides.get(emp["employeeId"]),
    )
    for i, emp in enumerate(st.session_state.employees)
]
fairness = compute_fairness_audit(analyses, st.session_state.budget_cap)
active_sign_off = next(
    (s for s in st.session_state.sign_off_ledger if s["cohortId"] == st.session_state.cohort_id),
    None,
)

tab1, tab2, tab3, tab4, tab5 = st.tabs([
    "1. Cohort Input & PII Shield",
    "2. Skill-Gap Matrix & TNA Triage",
    "3. 70-20-10 Recommender & ROI",
    "4. Bias & Fairness Audit",
    "5. HRBP Sign-Off & Audit Ledger",
])

# ---------------------------------------------------------------------------
# Tab 1: Cohort Input & PII Shield
# ---------------------------------------------------------------------------
with tab1:
    c1, c2, c3 = st.columns([2, 2, 2])
    with c1:
        if st.button("Load Sample A (Sales · 12)", use_container_width=True):
            st.session_state.cohort_id = "sample-a-sales"
            st.session_state.cohort_name = "Sample A: Mid-Market Sales & Account Management Cohort"
            st.session_state.budget_cap = 18000
            st.session_state.employees = SAMPLE_A_EMPLOYEES
            st.session_state.tna_overrides = {}
            st.session_state.ai_summary = None
            st.rerun()
    with c2:
        if st.button("Load Sample B (Engineering · 10)", use_container_width=True):
            st.session_state.cohort_id = "sample-b-engineering"
            st.session_state.cohort_name = "Sample B: Product & Operations Engineering Cohort"
            st.session_state.budget_cap = 25000
            st.session_state.employees = SAMPLE_B_EMPLOYEES
            st.session_state.tna_overrides = {}
            st.session_state.ai_summary = None
            st.rerun()
    with c3:
        new_cap = st.number_input(
            "Per-Employee Budget Cap (INR ₹)",
            min_value=3000,
            max_value=150000,
            step=1000,
            value=int(st.session_state.budget_cap),
        )
        st.session_state.budget_cap = int(new_cap)

    show_pii_preview = st.toggle("Show PII Masking Preview (Raw HR Input vs. Sanitized AI Payload)", value=True)
    if show_pii_preview and analyses:
        labels = [f"{a['raw']['fullName']} ({a['sanitized']['empToken']})" for a in analyses]
        chosen_idx = st.selectbox("Inspect Record", range(len(labels)), format_func=lambda i: labels[i])
        inspected = analyses[chosen_idx]
        left, right = st.columns(2)
        with left:
            st.subheader("Raw HRIS Input (Stays Local)")
            st.json({
                "fullName": inspected["raw"]["fullName"],
                "employeeId": inspected["raw"]["employeeId"],
                "email": inspected["raw"]["email"],
                "phone": inspected["raw"]["phone"],
                "gender": inspected["raw"]["gender"],
                "ageBand": inspected["raw"]["ageBand"],
                "location": f"{inspected['raw']['location']} ({inspected['raw']['city']})",
                "collegeBrand": inspected["raw"]["collegeBrand"],
                "ctcInr": f"₹{inspected['raw']['ctcInr']:,}",
                "medicalLeaveNotes": inspected["raw"]["medicalLeaveNotes"],
                "managerComment": inspected["raw"]["managerComment"],
            })
        with right:
            st.subheader("Sanitized AI Payload (0 PII Fields)")
            st.json(inspected["sanitized"])

    st.divider()
    up_col, tpl_col = st.columns([3, 1])
    with tpl_col:
        tpl_df = pd.DataFrame(SAMPLE_A_EMPLOYEES[:2])
        st.download_button(
            "Download CSV Template",
            data=tpl_df.to_csv(index=False).encode("utf-8"),
            file_name="skillorbit_cohort_template.csv",
            mime="text/csv",
            use_container_width=True,
        )
    with up_col:
        uploaded = st.file_uploader("Upload Custom HRIS Cohort (.csv)", type=["csv"])
        if uploaded is not None:
            try:
                df = pd.read_csv(uploaded)
                required = {"fullName", "skillName", "targetProficiency", "selfRating", "managerRating", "objectiveKpiScore"}
                if not required.issubset(set(df.columns)):
                    st.error(f"Missing required columns: {sorted(required - set(df.columns))}")
                else:
                    records = df.fillna("None").to_dict(orient="records")
                    st.session_state.cohort_id = f"custom-{uploaded.name}"
                    st.session_state.cohort_name = f"Custom Upload: {uploaded.name}"
                    st.session_state.employees = records
                    st.session_state.tna_overrides = {}
                    st.success(f"Loaded {len(records)} employee records from {uploaded.name}.")
            except Exception as exc:
                st.error(f"CSV error: {exc}")

    roster_df = pd.DataFrame([
        {
            "Token": a["sanitized"]["empToken"],
            "Employee": a["raw"]["fullName"],
            "Role & Location": f"{a['raw']['roleTitle']} · {a['raw']['location']} ({a['raw']['city']})",
            "Target Skill": a["raw"]["skillName"],
            "KPI": a["raw"]["objectiveKpiScore"],
            "Manager": a["raw"]["managerRating"],
            "Self": a["raw"]["selfRating"],
            "Study Hrs/Wk": a["raw"]["weeklyAvailabilityHours"],
        }
        for a in analyses
    ])
    st.dataframe(roster_df, use_container_width=True, hide_index=True)

# ---------------------------------------------------------------------------
# Tab 2: Skill-Gap Matrix & TNA Triage
# ---------------------------------------------------------------------------
with tab2:
    m1, m2, m3, m4 = st.columns(4)
    avg_gap = sum(a["weightedGapIndex"] for a in analyses) / max(1, len(analyses))
    div_cnt = sum(1 for a in analyses if a["hasRaterDivergence"])
    blk_cnt = sum(1 for a in analyses if a["isTrainingBlocked"])
    m1.metric("Avg Weighted Gap Index", f"{avg_gap:.2f}")
    m2.metric("Rater Divergence Alerts", div_cnt)
    m3.metric("Trainable Skill Gaps", len(analyses) - blk_cnt)
    m4.metric("Non-Training TNA Blocks", blk_cnt)

    matrix_df = pd.DataFrame([
        {
            "Token": a["sanitized"]["empToken"],
            "Employee": a["raw"]["fullName"],
            "Skill": a["raw"]["skillName"],
            "Target / Curr": f"{a['raw']['targetProficiency']:.1f} / {a['weightedCurrentScore']:.2f}",
            "Weighted Gap": a["weightedGapIndex"],
            "Priority": a["priorityTier"],
            "Rater Divergence": f"Δ {a['raterDivergence']:.2f} ({'ALERT' if a['hasRaterDivergence'] else 'Aligned'})",
            "TNA Triage Gate": a["tnaClassification"],
            "Allocation": "BLOCKED (₹0)" if a["isTrainingBlocked"] else f"₹{a['recommendedBudgetInr']:,}",
        }
        for a in analyses
    ])
    st.dataframe(matrix_df, use_container_width=True, hide_index=True)

# ---------------------------------------------------------------------------
# Tab 3: 70-20-10 Recommender & ROI
# ---------------------------------------------------------------------------
with tab3:
    total_spend = sum(a["recommendedBudgetInr"] for a in analyses)
    saved_spend = sum(st.session_state.budget_cap for a in analyses if a["isTrainingBlocked"])
    s1, s2, s3 = st.columns(3)
    s1.metric("Recommended Cohort Spend", f"₹{total_spend:,}")
    s2.metric("Waste Prevented (TNA Gate)", f"₹{saved_spend:,}")
    s3.metric("Max Budget Cap", f"₹{st.session_state.budget_cap * len(analyses):,}")

    if st.button("Synthesize AI Insights (Gemini)", type="primary"):
        client = get_gemini_client()
        if client is None:
            st.error("GEMINI_API_KEY is not configured in Streamlit Secrets or environment variables.")
        else:
            with st.spinner("Sending PII-redacted cohort payload to Gemini..."):
                try:
                    sanitized_payload = [a["sanitized"] for a in analyses]
                    model_id = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
                    resp = client.models.generate_content(
                        model=model_id,
                        contents=(
                            f"Analyze this strictly anonymized HR cohort (Budget cap INR {st.session_state.budget_cap}). "
                            f"Provide a 3-sentence executive summary on TNA blocks, rater divergence, and Kirkpatrick ROI:\n"
                            f"{json.dumps(sanitized_payload)}"
                        ),
                    )
                    st.session_state.ai_summary = resp.text
                except Exception as exc:
                    st.error(f"Gemini API call failed: {exc}")

    if st.session_state.ai_summary:
        st.info(st.session_state.ai_summary)

    for a in analyses:
        status_label = (
            "BLOCKED (₹0)"
            if a["isTrainingBlocked"]
            else f"₹{a['recommendedBudgetInr']:,} · {a['recommendedWeeklyHours']}h/wk"
        )
        with st.expander(f"{a['raw']['fullName']} ({a['sanitized']['empToken']}) — {status_label}"):
            if a["isTrainingBlocked"] or a["plan702010"] is None:
                st.warning(f"**{a['tnaClassification']}**: {a['nonTrainingRemediation']}")
            else:
                st.write(f"**10% Formal:** {a['plan702010']['formal10']}")
                st.write(f"**20% Coaching:** {a['plan702010']['coaching20']}")
                st.write(f"**70% On-the-Job:** {a['plan702010']['otj70']}")
                st.write(f"**Kirkpatrick L3 (60d):** {a['kirkpatrickRoi']['l3']}")
                st.write(f"**Kirkpatrick L4 (KPI):** {a['kirkpatrickRoi']['l4']}")

# ---------------------------------------------------------------------------
# Tab 4: Bias & Fairness Audit
# ---------------------------------------------------------------------------
with tab4:
    if fairness["overallStatus"] == "Equity Parity Alert":
        st.warning(f"Bias & Fairness Audit: **{fairness['overallStatus']}** ({fairness['alertCount']} / 3 dimensions flagged)")
    else:
        st.success("Bias & Fairness Audit: **Within Tolerance**")

    for dim in fairness["dimensions"]:
        st.subheader(f"{dim['dimension']} (Control KPI Tier: {dim['tier']})")
        st.caption(
            f"Rating Variance: {dim['ratingVariancePct']}% (Alert >= 15%) · "
            f"Budget Disparity: {dim['budgetDisparityPct']}% (Alert >= 20%) · "
            f"Status: {'Equity Parity Alert' if dim['alert'] else 'Within Tolerance'}"
        )
        st.dataframe(pd.DataFrame(dim["stats"]), use_container_width=True, hide_index=True)

    st.subheader("Counterfactual Invariance Check")
    st.dataframe(pd.DataFrame(fairness["counterfactuals"]), use_container_width=True, hide_index=True)

# ---------------------------------------------------------------------------
# Tab 5: HRBP Sign-Off & Audit Ledger
# ---------------------------------------------------------------------------
with tab5:
    st.info("**Advisory Only — Never auto-issues PIPs, alters appraisals, or commits L&D budget.**")
    st.markdown("**4-Stage Flow:** `1. AI Says` -> `2. Evidence` -> `3. Human Verification` -> `4. Final Conclusion`")

    ev_labels = [f"{a['raw']['fullName']} ({a['sanitized']['empToken']})" for a in analyses]
    ev_idx = st.selectbox("Inspect Verbatim Evidence", range(len(ev_labels)), format_func=lambda i: ev_labels[i], key="ev_sel")
    ev = analyses[ev_idx]
    st.code(
        "\n".join([
            f"Token: {ev['sanitized']['empToken']} | Hashed ID: {ev['sanitized']['hashedEmployeeId']}",
            f"Weighted Current: {ev['weightedCurrentScore']:.2f} | Target: {ev['raw']['targetProficiency']:.1f} | Weighted Gap: {ev['weightedGapIndex']:.2f} ({ev['priorityTier']})",
            f"Rater Divergence |Self - Mgr|: {ev['raterDivergence']:.2f}",
            f"TNA Gate: {ev['tnaClassification']} | Confidence: {ev['confidenceScore']}/100",
            f"Sanitized Note: {ev['sanitized']['sanitizedManagerComment']}",
        ]),
        language="text",
    )

    with st.form("hrbp_signoff_form"):
        hrbp_name = st.text_input("Reviewing HRBP Name", value="Meenakshi Iyer, Lead HRBP")
        decision = st.selectbox(
            "HRBP Governance Decision",
            ["Approve", "Adjust Budget/Course", "Reclassify as Non-Training Fix", "Send Back for Calibration"],
        )
        notes = st.text_area("Calibration & Sign-Off Notes", value="Verified gap math, TNA blocks, and fairness audit.")
        c_gap = st.checkbox("Verified weighted skill-gap math and rater divergence alerts")
        c_tna = st.checkbox("Confirmed TNA triage blocks formal course spend for workload/SOP bottlenecks")
        c_fair = st.checkbox("Reviewed Control-Group Equity Parity Audit and Counterfactual Invariance checks")
        c_adv = st.checkbox("Confirmed Advisory Only guardrail (no automated PIPs or budget commitments)")
        submitted = st.form_submit_button("Human HRBP Sign-Off")

        if submitted:
            if not hrbp_name.strip() or not (c_gap and c_tna and c_fair and c_adv):
                st.error("Enter HRBP name and confirm all 4 verification checkboxes before signing off.")
            else:
                snap_hash = f"AUD_{hashlib.sha256(f'{st.session_state.cohort_id}{len(analyses)}'.encode()).hexdigest()[:6].upper()}"
                st.session_state.sign_off_ledger.insert(0, {
                    "cohortId": st.session_state.cohort_id,
                    "cohortName": st.session_state.cohort_name,
                    "hrbpName": hrbp_name.strip(),
                    "decision": decision,
                    "notes": notes.strip(),
                    "snapshotHash": snap_hash,
                    "signedAt": datetime.now(timezone.utc).isoformat(),
                })
                st.rerun()

    unlocked = active_sign_off is not None
    if unlocked:
        st.success(f"Exports Unlocked — Signed by {active_sign_off['hrbpName']} ({active_sign_off['decision']} · {active_sign_off['snapshotHash']})")
        export_df = pd.DataFrame([
            {
                "Token": a["sanitized"]["empToken"],
                "Role": a["raw"]["roleTitle"],
                "Skill": a["raw"]["skillName"],
                "Weighted Gap": a["weightedGapIndex"],
                "TNA Gate": a["tnaClassification"],
                "Spend (INR)": a["recommendedBudgetInr"],
                "HRBP Decision": active_sign_off["decision"],
            }
            for a in analyses
        ])
        st.download_button(
            "Export Signed CSV",
            data=export_df.to_csv(index=False).encode("utf-8"),
            file_name=f"skillorbit_signed_{st.session_state.cohort_id}.csv",
            mime="text/csv",
        )
    else:
        st.info("Complete Human HRBP Sign-Off above to unlock Signed CSV export.")

    if st.session_state.sign_off_ledger:
        st.subheader("HRBP Sign-Off Audit Ledger")
        st.dataframe(pd.DataFrame(st.session_state.sign_off_ledger), use_container_width=True, hide_index=True)
