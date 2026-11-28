"""
Pydantic schemas for egg & tray analysis (OpenAI Vision endpoint).
"""
from typing import Any, Dict, Literal, Optional
from pydantic import BaseModel, Field


class TrayTypes(BaseModel):
    green_plastic: int = Field(default=0, ge=0, description="Number of green plastic egg trays")
    paper_cardboard: int = Field(default=0, ge=0, description="Number of paper/cardboard egg trays")
    other: int = Field(default=0, ge=0, description="Number of other-type egg trays")
    unknown: int = Field(default=0, ge=0, description="Trays whose material/type could not be determined")


class EggAnalysisResponse(BaseModel):
    success: bool = True
    egg_count: int = Field(default=0, ge=0, description="Number of individual visible eggs")
    tray_count: int = Field(default=0, ge=0, description="Number of physical egg trays")
    expected_egg_count: Optional[int] = Field(default=0, ge=0, description="Expected egg count (tray_count * 30)")
    missing_egg_count: Optional[int] = Field(default=0, ge=0, description="Missing egg count (expected - detected)")
    hen_count: int = Field(default=0, ge=0, description="Number of hens")
    tray_types: TrayTypes = Field(default_factory=TrayTypes)
    confidence: Literal["high", "medium", "low"] = Field(
        default="medium",
        description=(
            "high = clear image, all objects countable; "
            "medium = some partial occlusion; "
            "low = blurry/heavily occluded"
        ),
    )
    image_quality: Literal["good", "fair", "poor"] = Field(
        default="fair",
        description="Overall visual quality of the uploaded image",
    )
    notes: str = Field(default="", description="Brief explanation of findings or uncertainty")
    annotated_image: Optional[str] = Field(default=None, description="Base64 encoded annotated image with bounding boxes")
    top_annotated_image: Optional[str] = Field(default=None, description="Base64 encoded top-view annotated image")
    side_annotated_image: Optional[str] = Field(default=None, description="Base64 encoded side-view annotated image")
    num_stacks: Optional[int] = Field(default=None, description="Number of stacks detected in top view")
    stack_height: Optional[int] = Field(default=None, description="Max stack height detected in side view")
    col_heights: Optional[list] = Field(default=None, description="List of detected column layer heights")
    auto_swapped: Optional[bool] = Field(default=False, description="Whether view orientation was automatically swapped")
    session_id: Optional[str] = Field(default=None, description="Database record ID for this egg count session")
    created_at: Optional[str] = Field(default=None, description="ISO timestamp when detection occurred")



class ChatAnalyzeResponse(BaseModel):
    reply: str = Field(description="AI assistant's natural-language answer")
    analysis: Optional[EggAnalysisResponse] = Field(
        default=None,
        description="Structured analysis result if an image was provided",
    )
    chart_data: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Structured visualization metrics and chart data for inline chat rendering",
    )
