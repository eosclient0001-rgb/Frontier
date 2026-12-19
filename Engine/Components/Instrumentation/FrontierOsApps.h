/*============================================================================================================================================
                                                        FRONTIEROSAPPS.H
============================================================================================================================================*/
// 🧩 1:1 C++20 encoders for all Frontier OS applications (Vehicle Suite + System & Social Suite)

#pragma once

#include "Engine/Components/Instrumentation/FrontierOsUi.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

namespace Frontier::Components::Instrumentation::FrontierOs
{

// Vehicle Suite (FrontierOsApps_Vehicle.cpp)
void EncodeAppTune(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeAppPaint(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppLighting(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppTelemetry(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeAppCockpit(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeAppEnergy(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);

// System & Entertainment Suite (FrontierOsApps_Host.cpp)
void EncodeAppStore(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppSettings(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppGallery(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppRadio(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppMessaging(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppExchange(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppOnline(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppFinance(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppNewsstand(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppArcadeGame(const UiContext& Ctx, const FrontierOsState& State, const HmiInteractiveConfiguration& HmiCfg);

} // namespace Frontier::Components::Instrumentation::FrontierOs
