import namespace from "namespace";
import Vkaria from "./vkaria";
import Host from "./host";
import Weather from "./weather";

var Client = namespace("Isometrica.Client");

Client.Vkaria = Vkaria;
//where the world runs: in the page, or on a worker (client/host)
Client.Host = Host;
//the weather, for the world tools to hold it at a kind (tools/world/frames)
Client.Weather = Weather;

export default Client;
