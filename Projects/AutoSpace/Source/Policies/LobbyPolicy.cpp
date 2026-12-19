/*============================================================================================================================================
                                                            LOBBYPOLICY.CPP
============================================================================================================================================*/
// 🧩 Declarative LobbyPolicy engine for single-level Studio Lobby selection inside AutoSpace

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Policies/LobbyPolicy.h"

#include <algorithm>

namespace AutoSpace
{

LobbyPolicy LobbyPolicyEngine::BuildDefault(StudioLobbyId Lobby) noexcept
{
    LobbyPolicy Policy {};
    Policy.SelectedLobby              = Lobby;
    // Fluid / volumetric smoke & particle clouds are disabled in Level 4 (Training Ground) for clean high-FPS driving
    Policy.EnableEngineParticles      = (Lobby != StudioLobbyId::StudioLobby4TrainingGround);
    Policy.LeaveBotanicalAndRockBlank = true;
    Policy.EnableStudioLightingRigs   = true;
    Policy.EnableCameraRigs           = true;
    Policy.EnableCrewProps            = true;
    Policy.EnableConfiguratorOrbit    = (Lobby != StudioLobbyId::StudioLobby4TrainingGround);
    Policy.EnableHeroVehiclePhysics   = true;
    Policy.ActiveCameraPresetIndex    = 0u;
    ClampToSafeBounds(Policy);
    return Policy;
}

void LobbyPolicyEngine::ClampToSafeBounds(LobbyPolicy& InOutPolicy) noexcept
{
    const uint8_t Raw = static_cast<uint8_t>(InOutPolicy.SelectedLobby);
    if (Raw < 1u || Raw > 7u)
    {
        InOutPolicy.SelectedLobby = StudioLobbyId::StudioLobby1Cyclorama;
    }
    InOutPolicy.ActiveCameraPresetIndex = std::min(InOutPolicy.ActiveCameraPresetIndex, 5u);
    if (InOutPolicy.SelectedLobby == StudioLobbyId::StudioLobby4TrainingGround)
    {
        InOutPolicy.EnableEngineParticles = false;
    }
    // Standing constraint: rocks, plants, and leaves stay blank across single-level lobbies
    InOutPolicy.LeaveBotanicalAndRockBlank = true;
}

std::string_view LobbyPolicyEngine::QuerySlug(StudioLobbyId Lobby) noexcept
{
    switch (Lobby)
    {
        case StudioLobbyId::StudioLobby2ForestStage:          return "studio-lobby-2";
        case StudioLobbyId::StudioLobby3RacingGarage:         return "studio-lobby-3";
        case StudioLobbyId::StudioLobby4TrainingGround:       return "training-ground";
        case StudioLobbyId::StudioLobby5EditorialBts:         return "studio-1-editorial-bts";
        case StudioLobbyId::StudioLobby6SymmetricalBounceHmi: return "studio-2-bounce-hmi";
        case StudioLobbyId::StudioLobby7WarehouseCornerCove:  return "studio-3-warehouse-cove";
        case StudioLobbyId::StudioLobby1Cyclorama:
        default:                                              return "studio-lobby";
    }
}

std::string_view LobbyPolicyEngine::QueryLabel(StudioLobbyId Lobby) noexcept
{
    switch (Lobby)
    {
        case StudioLobbyId::StudioLobby2ForestStage:          return "Classic 2 · Forest Stage";
        case StudioLobbyId::StudioLobby3RacingGarage:         return "Classic 3 · Racing Garage";
        case StudioLobbyId::StudioLobby4TrainingGround:       return "Lobby 4 · Training Ground";
        case StudioLobbyId::StudioLobby5EditorialBts:         return "Studio 1 · Editorial BTS";
        case StudioLobbyId::StudioLobby6SymmetricalBounceHmi: return "Studio 2 · Symmetrical Bounce HMI";
        case StudioLobbyId::StudioLobby7WarehouseCornerCove:  return "Studio 3 · Warehouse Corner Cove";
        case StudioLobbyId::StudioLobby1Cyclorama:
        default:                                              return "Classic 1 · Cyclorama";
    }
}

bool LobbyPolicyEngine::ParseLobbyId(std::string_view Text, StudioLobbyId& OutLobby) noexcept
{
    if (Text == "1" || Text == "lobby1" || Text == "lobby-1" || Text == "studio-lobby" || Text == "cyclorama")
    {
        OutLobby = StudioLobbyId::StudioLobby1Cyclorama;
        return true;
    }
    if (Text == "2" || Text == "lobby2" || Text == "lobby-2" || Text == "studio-lobby-2" || Text == "forest")
    {
        OutLobby = StudioLobbyId::StudioLobby2ForestStage;
        return true;
    }
    if (Text == "3" || Text == "lobby3" || Text == "lobby-3" || Text == "studio-lobby-3" || Text == "garage")
    {
        OutLobby = StudioLobbyId::StudioLobby3RacingGarage;
        return true;
    }
    if (Text == "4" || Text == "lobby4" || Text == "lobby-4" || Text == "studio-lobby-4" ||
        Text == "training" || Text == "training-ground" || Text == "proving-ground")
    {
        OutLobby = StudioLobbyId::StudioLobby4TrainingGround;
        return true;
    }
    if (Text == "5" || Text == "lobby5" || Text == "studio1" || Text == "studio-1" ||
        Text == "studio-1-editorial-bts" || Text == "editorial" || Text == "editorial-bts")
    {
        OutLobby = StudioLobbyId::StudioLobby5EditorialBts;
        return true;
    }
    if (Text == "6" || Text == "lobby6" || Text == "studio2" || Text == "studio-2" ||
        Text == "studio-2-bounce-hmi" || Text == "bounce" || Text == "bounce-hmi")
    {
        OutLobby = StudioLobbyId::StudioLobby6SymmetricalBounceHmi;
        return true;
    }
    if (Text == "7" || Text == "lobby7" || Text == "studio3" || Text == "studio-3" ||
        Text == "studio-3-warehouse-cove" || Text == "warehouse" || Text == "corner-cove")
    {
        OutLobby = StudioLobbyId::StudioLobby7WarehouseCornerCove;
        return true;
    }
    return false;
}

} // namespace AutoSpace
